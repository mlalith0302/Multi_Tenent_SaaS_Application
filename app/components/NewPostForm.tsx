'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function NewPostForm() {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit() {
    if (!title || !content) return
    setLoading(true)

    await fetch('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, content }),
    })

    setTitle('')
    setContent('')
    setLoading(false)
    router.refresh()
  }

  return (
    <div className="border rounded-lg p-6 mb-8 bg-gray-50">
      <h2 className="text-lg font-semibold mb-4">Write a New Post</h2>
      <input
        type="text"
        placeholder="Post title..."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full border rounded-lg px-4 py-2 mb-3 text-sm"
      />
      <textarea
        placeholder="Write your content here..."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={4}
        className="w-full border rounded-lg px-4 py-2 mb-3 text-sm"
      />
      <button
        onClick={handleSubmit}
        disabled={loading}
        className="bg-black text-white px-6 py-2 rounded-lg text-sm disabled:opacity-50"
      >
        {loading ? 'Publishing...' : 'Publish Post'}
      </button>
    </div>
  )
}