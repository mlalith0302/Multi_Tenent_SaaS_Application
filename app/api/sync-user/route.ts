import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/db'
import { users, tenants } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const clerkUser = await currentUser()
  if (!clerkUser) return NextResponse.json({ error: 'No user' }, { status: 401 })

  // Get tenant from subdomain
  const headersList = await headers()
  const host = headersList.get('host') || ''
  const subdomain = host.split('.')[0]

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.subdomain, subdomain),
  })

  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })

  const email = clerkUser.emailAddresses[0]?.emailAddress
  const name = `${clerkUser.firstName ?? ''} ${clerkUser.lastName ?? ''}`.trim() || email

  // Check if user already exists
  const existing = await db.query.users.findFirst({
    where: eq(users.email, email),
  })

  if (!existing) {
    await db.insert(users).values({
      tenantId: tenant.id,
      email,
      name,
    })
  }

  return NextResponse.json({ success: true })
}