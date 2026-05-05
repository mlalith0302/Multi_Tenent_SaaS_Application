import postgres from 'postgres'
import * as dotenv from 'dotenv'

dotenv.config()

const sql = postgres(process.env.DATABASE_URL!)

async function runBenchmark() {
  console.log('🔬 Starting Shared Schema Benchmark...\n')

  // Get both tenants
  const [tenantA] = await sql`SELECT * FROM tenants WHERE subdomain = 'techblog'`
  const [tenantB] = await sql`SELECT * FROM tenants WHERE subdomain = 'foodblog'`

  console.log(`Tenant A: ${tenantA.name} (${tenantA.id})`)
  console.log(`Tenant B: ${tenantB.name} (${tenantB.id})\n`)

  const ITERATIONS = 1000

  // ─────────────────────────────────────
  // TEST 1: Query performance
  // ─────────────────────────────────────
  console.log(`📊 TEST 1: Query Performance (${ITERATIONS} iterations)`)

  const start = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    await sql`SELECT * FROM posts WHERE tenant_id = ${tenantA.id}`
  }
  const end = performance.now()

  const totalMs = end - start
  const avgMs = totalMs / ITERATIONS

  console.log(`  Total time:    ${totalMs.toFixed(2)}ms`)
  console.log(`  Avg per query: ${avgMs.toFixed(3)}ms`)
  console.log(`  Throughput:    ${(ITERATIONS / (totalMs / 1000)).toFixed(0)} queries/sec\n`)

  // ─────────────────────────────────────
  // TEST 2: Security / Isolation check
  // ─────────────────────────────────────
  console.log('🔒 TEST 2: Isolation Security Check')

  const tenantAPosts = await sql`SELECT * FROM posts WHERE tenant_id = ${tenantA.id}`
  const tenantBPosts = await sql`SELECT * FROM posts WHERE tenant_id = ${tenantB.id}`

  // Simulate a bug — query WITHOUT tenant filter (dangerous!)
  const allPosts = await sql`SELECT * FROM posts`

  console.log(`  Tenant A posts: ${tenantAPosts.length}`)
  console.log(`  Tenant B posts: ${tenantBPosts.length}`)
  console.log(`  All posts (no filter - DANGER): ${allPosts.length}`)

  // Check if any tenant A post appears in tenant B results
  const leak = tenantAPosts.some(p => tenantBPosts.find(b => b.id === p.id))
  console.log(`  Cross-tenant leak detected: ${leak ? '🚨 YES - BREACH!' : '✅ NO - Safe'}\n`)

  // ─────────────────────────────────────
  // TEST 3: Scalability — more tenants
  // ─────────────────────────────────────
  console.log('📈 TEST 3: Scalability — Seed & Query 50 Tenants')

  // Seed 50 fake tenants with posts
  const fakeTenantIds: string[] = []
  for (let i = 0; i < 50; i++) {
    const [t] = await sql`
      INSERT INTO tenants (name, subdomain)
      VALUES (${`Tenant ${i}`}, ${`tenant${i}-bench`})
      ON CONFLICT (subdomain) DO UPDATE SET name = EXCLUDED.name
      RETURNING id
    `
    fakeTenantIds.push(t.id)

    // Add a fake user and post for each
    const [u] = await sql`
      INSERT INTO users (tenant_id, email, name)
      VALUES (${t.id}, ${`user${i}@bench.com`}, ${`User ${i}`})
      ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
      RETURNING id
    `
    await sql`
      INSERT INTO posts (tenant_id, author_id, title, content, published)
      VALUES (${t.id}, ${u.id}, ${`Post by Tenant ${i}`}, ${'Benchmark content'}, true)
      ON CONFLICT DO NOTHING
    `
  }

  // Now measure query time with 50 tenants in DB
  const start2 = performance.now()
  for (let i = 0; i < ITERATIONS; i++) {
    const randomId = fakeTenantIds[Math.floor(Math.random() * fakeTenantIds.length)]
    await sql`SELECT * FROM posts WHERE tenant_id = ${randomId}`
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
  console.log('📋 BENCHMARK SUMMARY — Shared Schema')
  console.log('═══════════════════════════════════════')
  console.log(`Strategy:          Shared Schema + App-Level Filtering`)
  console.log(`Avg query time:    ${avgMs.toFixed(3)}ms (2 tenants)`)
  console.log(`Avg query time:    ${avgMs2.toFixed(3)}ms (50 tenants)`)
  console.log(`Isolation method:  WHERE tenant_id = $1`)
  console.log(`Security risk:     App must ALWAYS include filter`)
  console.log(`Scalability:       High (single DB, shared pool)`)
  console.log('═══════════════════════════════════════\n')

  await sql.end()
  process.exit(0)
}

runBenchmark().catch(console.error)