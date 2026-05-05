import postgres from 'postgres'
import * as dotenv from 'dotenv'

dotenv.config()

async function runBenchmark() {
  console.log('🔬 Starting Row Level Security (RLS) Benchmark...\n')

  const sql =  postgres(process.env.RLS_DATABASE_URL!, { max: 1 })

  const [tenantA] = await sql`SELECT * FROM tenants WHERE subdomain = 'techblog'`
  const [tenantB] = await sql`SELECT * FROM tenants WHERE subdomain = 'foodblog'`

  console.log(`Tenant A: ${tenantA.name} (${tenantA.id})`)
  console.log(`Tenant B: ${tenantB.name} (${tenantB.id})\n`)

  const ITERATIONS = 1000

  // ─────────────────────────────────────
  // TEST 1: Query performance with RLS
  // ─────────────────────────────────────
  console.log(`📊 TEST 1: Query Performance with RLS (${ITERATIONS} iterations)`)

  const start = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    await sql`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`
    await sql`SELECT * FROM posts`
  }
  const end = performance.now()

  const totalMs = end - start
  const avgMs = totalMs / ITERATIONS

  console.log(`  Total time:    ${totalMs.toFixed(2)}ms`)
  console.log(`  Avg per query: ${avgMs.toFixed(3)}ms`)
  console.log(`  Throughput:    ${(ITERATIONS / (totalMs / 1000)).toFixed(0)} queries/sec\n`)

  // ─────────────────────────────────────
  // TEST 2: Security check using separate connections
  // ─────────────────────────────────────
  console.log('🔒 TEST 2: Isolation Security Check')

  const sqlA = postgres(process.env.RLS_DATABASE_URL!, { max: 1 })
  await sqlA`SELECT set_config('app.tenant_id', ${tenantA.id}, false)`
  const tenantAPosts = await sqlA`SELECT id, tenant_id FROM posts`
  await sqlA.end()

  const sqlB = postgres(process.env.RLS_DATABASE_URL!, { max: 1 })
  await sqlB`SELECT set_config('app.tenant_id', ${tenantB.id}, false)`
  const tenantBPosts = await sqlB`SELECT id, tenant_id FROM posts`
  await sqlB.end()

  console.log(`  Tenant A sees: ${tenantAPosts.length} posts`)
  console.log(`  Tenant B sees: ${tenantBPosts.length} posts`)

  // Check all posts belong to correct tenant
  const aHasBPosts = tenantAPosts.some((p: any) => p.tenant_id === tenantB.id)
  const bHasAPosts = tenantBPosts.some((p: any) => p.tenant_id === tenantA.id)
  const leak = aHasBPosts || bHasAPosts

  console.log(`  Cross-tenant leak detected: ${leak ? '🚨 YES - BREACH!' : '✅ NO - Safe'}\n`)

  // ─────────────────────────────────────
  // TEST 3: Scalability with 50 tenants
  // ─────────────────────────────────────
  console.log('📈 TEST 3: Scalability — Query 50 Tenants with RLS')

    const allTenants = await sql`SELECT id FROM tenants LIMIT 50`

  const start2 = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    const randomTenant = allTenants[Math.floor(Math.random() * allTenants.length)]
    await sql`SELECT set_config('app.tenant_id', ${randomTenant.id}, false)`
    await sql`SELECT * FROM posts`
  }
  const end2 = performance.now()

  const totalMs2 = end2 - start2
  const avgMs2 = totalMs2 / ITERATIONS

  console.log(`  Total time:    ${totalMs2.toFixed(2)}ms`)
  console.log(`  Avg per query: ${avgMs2.toFixed(3)}ms`)
  console.log(`  Throughput:    ${(ITERATIONS / (totalMs2 / 1000)).toFixed(0)} queries/sec\n`)

  // ─────────────────────────────────────
  // SUMMARY
  // ─────────────────────────────────────
  console.log('═══════════════════════════════════════')
  console.log('📋 BENCHMARK SUMMARY — RLS vs Shared Schema')
  console.log('═══════════════════════════════════════')
  console.log(`${'Strategy'.padEnd(20)} ${'Avg (2 tenants)'.padEnd(18)} ${'Avg (50 tenants)'.padEnd(18)} Throughput`)
  console.log(`${'─'.repeat(75)}`)
  console.log(`${'Shared Schema'.padEnd(20)} ${'0.141ms'.padEnd(18)} ${'0.113ms'.padEnd(18)} ~8,000 q/s`)
  console.log(`${'RLS'.padEnd(20)} ${(avgMs.toFixed(3) + 'ms').padEnd(18)} ${(avgMs2.toFixed(3) + 'ms').padEnd(18)} ${(ITERATIONS / (totalMs2 / 1000)).toFixed(0)} q/s`)
  console.log('═══════════════════════════════════════\n')

  await sql.end()
  process.exit(0)
}

runBenchmark().catch(console.error)