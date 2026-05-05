import { db } from '@/db';
import { tenants } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';

export async function getCurrentTenant() {
  const headersList = await headers();
  const host = headersList.get('host') || '';
  
  // Extract subdomain: "techblog.localhost:3000" → "techblog"
  const subdomain = host.split('.')[0];
  
  if (!subdomain || subdomain === 'localhost') {
    return null;
  }

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.subdomain, subdomain),
  });

  return tenant ?? null;
}