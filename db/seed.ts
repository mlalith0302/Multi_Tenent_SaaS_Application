import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { tenants, users, posts } from './schema';
import * as dotenv from 'dotenv';

dotenv.config();

const client = postgres(process.env.DATABASE_URL!);
const db = drizzle(client);

async function seed() {
  console.log('🌱 Seeding database...');

  // Create 2 tenants
  const [tenantA, tenantB] = await db.insert(tenants).values([
    { name: 'Tech Blog', subdomain: 'techblog' },
    { name: 'Food Blog', subdomain: 'foodblog' },
  ]).returning();

  console.log('✅ Tenants created:', tenantA.name, '&', tenantB.name);

  // Create users for each tenant
  const [userA, userB] = await db.insert(users).values([
    { tenantId: tenantA.id, email: 'alice@techblog.com', name: 'Alice' },
    { tenantId: tenantB.id, email: 'bob@foodblog.com', name: 'Bob' },
  ]).returning();

  console.log('✅ Users created:', userA.name, '&', userB.name);

  // Create posts for each tenant
  await db.insert(posts).values([
    { tenantId: tenantA.id, authorId: userA.id, title: 'Getting Started with TypeScript', content: 'TypeScript is amazing...', published: true },
    { tenantId: tenantA.id, authorId: userA.id, title: 'Next.js App Router Guide', content: 'The App Router changes everything...', published: true },
    { tenantId: tenantB.id, authorId: userB.id, title: 'Best Pizza Recipe', content: 'The secret is in the dough...', published: true },
    { tenantId: tenantB.id, authorId: userB.id, title: 'Homemade Pasta', content: 'Fresh pasta in 30 minutes...', published: true },
  ]);

  console.log('✅ Posts created!');
  console.log('🎉 Done!');
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});