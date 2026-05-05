import { auth, currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/db'
import { posts, users, tenants } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'

export async function POST(req: Request) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { title, content } = await req.json()
  if (!title || !content) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  // Get tenant from subdomain
  const headersList = await headers()
  const host = headersList.get('host') || ''
  const subdomain = host.split('.')[0]

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.subdomain, subdomain),
  })
  if (!tenant) return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })

  // Get the user from our DB
  const clerkUser = await currentUser()
  const email = clerkUser?.emailAddresses[0]?.emailAddress
  const dbUser = await db.query.users.findFirst({
    where: eq(users.email, email!),
  })
  if (!dbUser) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  // Create the post — always scoped to this tenant
  const [post] = await db.insert(posts).values({
    tenantId: tenant.id,
    authorId: dbUser.id,
    title,
    content,
    published: true,
  }).returning()

  return NextResponse.json({ post })
}