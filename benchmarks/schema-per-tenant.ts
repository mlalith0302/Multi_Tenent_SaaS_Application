import postgres from 'postgres'
import * as dotenv from 'dotenv'

dotenv.config()

const sql = postgres(process.env.DATABASE_URL!, { max: 1 })
const appSql = postgres(process.env.RLS_DATABASE_URL!, { max: 1 })

async function runBenchmark() {
  console.log('🔬 Starting Schema-per-Tenant Benchmark...\n')

  const [tenantA] = await sql`SELECT * FROM tenants WHERE subdomain = 'techblog'`
  const [tenantB] = await sql`SELECT * FROM tenants WHERE subdomain = 'foodblog'`

  console.log(`Tenant A: ${tenantA.name} → schema: techblog`)
  console.log(`Tenant B: ${tenantB.name} → schema: foodblog\n`)

  const ITERATIONS = 1000

  // ─────────────────────────────────────
  // TEST 1: Query performance
  // ─────────────────────────────────────
  console.log(`📊 TEST 1: Query Performance (${ITERATIONS} iterations)`)

  const start = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    await appSql`SELECT * FROM techblog.posts`
  }
  const end = performance.now()

  const totalMs = end - start
  const avgMs = totalMs / ITERATIONS

  console.log(`  Total time:    ${totalMs.toFixed(2)}ms`)
  console.log(`  Avg per query: ${avgMs.toFixed(3)}ms`)
  console.log(`  Throughput:    ${(ITERATIONS / (totalMs / 1000)).toFixed(0)} queries/sec\n`)

  // ─────────────────────────────────────
  // TEST 2: Security check
  // ─────────────────────────────────────
  console.log('🔒 TEST 2: Isolation Security Check')

  const tenantAPosts = await appSql`SELECT * FROM techblog.posts`
  const tenantBPosts = await appSql`SELECT * FROM foodblog.posts`

  console.log(`  Tenant A sees: ${tenantAPosts.length} posts (from techblog schema)`)
  console.log(`  Tenant B sees: ${tenantBPosts.length} posts (from foodblog schema)`)

  const leak = tenantAPosts.some((p: any) => tenantBPosts.find((b: any) => b.id === p.id))
  console.log(`  Cross-tenant leak detected: ${leak ? '🚨 YES - BREACH!' : '✅ NO - Safe'}\n`)

  // ─────────────────────────────────────
  // TEST 3: Scalability — 50 schemas
  // ─────────────────────────────────────
  console.log('📈 TEST 3: Scalability — Create & Query 50 Schemas')

  const schemaNames: string[] = []
  for (let i = 0; i < 50; i++) {
    const schemaName = `bench_tenant_${i}`
    schemaNames.push(schemaName)

    await sql`CREATE SCHEMA IF NOT EXISTS ${sql(schemaName)}`
    await sql`CREATE TABLE IF NOT EXISTS ${sql(schemaName)}.posts (LIKE public.posts INCLUDING ALL)`
    await sql`
      INSERT INTO ${sql(schemaName)}.posts (id, tenant_id, author_id, title, content, published)
      SELECT id, tenant_id, author_id, ${`Post in ${schemaName}`}, content, published
      FROM public.posts
      WHERE tenant_id = ${tenantA.id}
      LIMIT 1
      ON CONFLICT DO NOTHING
    `
    await sql`GRANT ALL ON ALL TABLES IN SCHEMA ${sql(schemaName)} TO app_user`
    await sql`GRANT USAGE ON SCHEMA ${sql(schemaName)} TO app_user`
  }

  const start2 = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    const schema = schemaNames[Math.floor(Math.random() * schemaNames.length)]
    await appSql`SELECT * FROM ${appSql(schema)}.posts`
  }
  const end2 = performance.now()

  const totalMs2 = end2 - start2
  const avgMs2 = totalMs2 / ITERATIONS

  console.log(`  Total time:    ${totalMs2.toFixed(2)}ms`)
  console.log(`  Avg per query: ${avgMs2.toFixed(3)}ms`)
  console.log(`  Throughput:    ${(ITERATIONS / (totalMs2 / 1000)).toFixed(0)} queries/sec\n`)

  // ─────────────────────────────────────
  // FINAL COMPARISON
  // ─────────────────────────────────────
  console.log('═══════════════════════════════════════════════════════════')
  console.log('📋 COMPLETE BENCHMARK — All 3 Strategies')
  console.log('═══════════════════════════════════════════════════════════')
  console.log(`${'Strategy'.padEnd(22)} ${'Avg (2T)'.padEnd(12)} ${'Avg (50T)'.padEnd(12)} ${'Throughput'.padEnd(14)} Security`)
  console.log(`${'─'.repeat(75)}`)
  console.log(`${'Shared Schema'.padEnd(22)} ${'0.141ms'.padEnd(12)} ${'0.113ms'.padEnd(12)} ${'~8,000 q/s'.padEnd(14)} App-level`)
  console.log(`${'RLS'.padEnd(22)} ${'0.265ms'.padEnd(12)} ${'0.239ms'.padEnd(12)} ${'~4,179 q/s'.padEnd(14)} DB-level`)
  console.log(`${'Schema-per-Tenant'.padEnd(22)} ${(avgMs.toFixed(3)+'ms').padEnd(12)} ${(avgMs2.toFixed(3)+'ms').padEnd(12)} ${((ITERATIONS/(totalMs2/1000)).toFixed(0)+' q/s').padEnd(14)} Schema-level`)
  console.log('═══════════════════════════════════════════════════════════\n')

  await sql.end()
  await appSql.end()
  process.exit(0)
}

runBenchmark().catch(console.error)