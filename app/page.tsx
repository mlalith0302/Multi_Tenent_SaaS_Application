import { getCurrentTenant } from '@/lib/tenent'
import { db } from '@/db'
import { posts, users } from '@/db/schema'
import { eq } from 'drizzle-orm'
import { UserButton, SignedIn, SignedOut, SignInButton } from '@clerk/nextjs'
import { auth, currentUser } from '@clerk/nextjs/server'
import NewPostForm from './components/NewPostForm'

export default async function Home() {
  const tenant = await getCurrentTenant()

  if (!tenant) {
    return (
      <main className="min-h-screen p-12">
        <h1 className="text-3xl font-bold mb-4">Multi-Tenant Blog</h1>
        <p className="text-gray-600">Visit a tenant subdomain to see their blog:</p>
        <ul className="mt-4 space-y-2">
          <li><a href="http://techblog.localhost:3000" className="text-blue-500 underline">techblog.localhost:3000</a></li>
          <li><a href="http://foodblog.localhost:3000" className="text-blue-500 underline">foodblog.localhost:3000</a></li>
        </ul>
      </main>
    )
  }

  // Sync Clerk user to our DB
  const { userId } = await auth()
  if (userId) {
    const clerkUser = await currentUser()
    if (clerkUser) {
      const email = clerkUser.emailAddresses[0]?.emailAddress
      const name = `${clerkUser.firstName ?? ''} ${clerkUser.lastName ?? ''}`.trim() || email
      const existing = await db.query.users.findFirst({ where: eq(users.email, email) })
      if (!existing) {
        await db.insert(users).values({ tenantId: tenant.id, email, name })
      }
    }
  }

  // Fetch posts for this tenant only
  const tenantPosts = await db.query.posts.findMany({
    where: eq(posts.tenantId, tenant.id),
  })

  return (
    <main className="min-h-screen p-12 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold">{tenant.name}</h1>
          <p className="text-gray-500">@{tenant.subdomain}</p>
        </div>
        <div>
          <SignedIn>
            <UserButton afterSignOutUrl="/" />
          </SignedIn>
          <SignedOut>
            <SignInButton mode="modal">
              <button className="bg-black text-white px-4 py-2 rounded-lg">
                Sign In
              </button>
            </SignInButton>
          </SignedOut>
        </div>
      </div>

      {/* New Post Form — only for signed in users */}
      <SignedIn>
        <NewPostForm />
      </SignedIn>

      {/* Posts List */}
      <div className="space-y-6">
        {tenantPosts.map((post) => (
          <div key={post.id} className="border rounded-lg p-6">
            <h2 className="text-xl font-semibold">{post.title}</h2>
            <p className="text-gray-600 mt-2">{post.content}</p>
            <span className={`mt-3 inline-block text-sm px-2 py-1 rounded ${post.published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
              {post.published ? 'Published' : 'Draft'}
            </span>
          </div>
        ))}
      </div>
    </main>
  )
}