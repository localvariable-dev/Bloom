import { zodResolver } from '@hookform/resolvers/zod'
import { Heart, Info, MessageCircle, Plus, Send, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { FieldLabel, Input, Select, Textarea } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { useBloomStore } from '@/hooks/useBloomStore'
import type { CommunityPost, CommunityTopic } from '@/types/bloom'
import { cn } from '@/utils/cn'
import { COMMUNITY_TOPICS, createId } from '@/utils/constants'
import { formatDisplayDate } from '@/utils/cycleCalculations'

const postSchema = z.object({
  topic: z.enum([
    'Cycle & Flow',
    'Symptoms & Relief',
    'Mood & Wellness',
    'PCOS & Endo',
    'Lifestyle',
  ]),
  title: z.string().min(3, 'Title must be at least 3 characters').max(120),
  content: z.string().min(10, 'Share a few more words (min 10 characters)').max(1000),
  isAnonymous: z.boolean(),
})

type PostFormValues = z.infer<typeof postSchema>

export function CommunityPage() {
  const {
    profile,
    community,
    saveCommunityPost,
    deleteCommunityPost,
    toggleCommunityLike,
    addCommunityComment,
  } = useBloomStore()
  const { toast } = useToast()

  const [selectedTopic, setSelectedTopic] = useState<string>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CommunityPost | null>(null)
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [commentAnon, setCommentAnon] = useState<Record<string, boolean>>({})
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({})

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PostFormValues>({
    resolver: zodResolver(postSchema),
    defaultValues: {
      topic: 'Symptoms & Relief',
      title: '',
      content: '',
      isAnonymous: false,
    },
  })

  const filteredPosts = useMemo(() => {
    return community.filter((p) => selectedTopic === 'all' || p.topic === selectedTopic)
  }, [community, selectedTopic])

  const onCreatePost = (values: PostFormValues) => {
    const authorName = values.isAnonymous
      ? 'Anonymous Bloom'
      : profile?.preferredName?.trim() || 'Local User'

    saveCommunityPost({
      id: createId('post'),
      authorName,
      isAnonymous: values.isAnonymous,
      topic: values.topic as CommunityTopic,
      title: values.title.trim(),
      content: values.content.trim(),
      likes: 0,
      likedByUser: false,
      comments: [],
      createdAt: new Date().toISOString(),
      isOwnDemo: true,
    })

    reset()
    setModalOpen(false)
    toast({
      title: 'Demo post created',
      description: 'Saved locally in your browser (not published to external users).',
    })
  }

  const handleAddComment = (postId: string) => {
    const text = (commentDrafts[postId] ?? '').trim()
    if (!text) return
    const isAnon = Boolean(commentAnon[postId])
    const authorName = isAnon ? 'Anonymous Bloom' : profile?.preferredName?.trim() || 'Local User'

    addCommunityComment(postId, {
      id: createId('cmt'),
      postId,
      authorName,
      isAnonymous: isAnon,
      content: text,
      createdAt: new Date().toISOString(),
      isOwnDemo: true,
    })

    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }))
    setExpandedComments((prev) => ({ ...prev, [postId]: true }))
    toast({ title: 'Comment added (local demo)' })
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-3xl text-ink sm:text-4xl">Community</h1>
            <Badge tone="lavender">Shared Discussions</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Connect with other BLOOM members. Only posts and comments you publish appear here.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Demo Post
        </Button>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-[var(--bloom-border-strong)] bg-lavender/45 p-4 text-xs leading-relaxed text-ink">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <div>
          <p className="font-medium">Community Privacy</p>
          <p className="mt-0.5 text-ink-muted">
            Your private cycle, symptom, check-in, and journal records are never exposed here. Only
            posts and comments you explicitly submit are published, with an anonymous option.
          </p>
        </div>
      </div>

      {/* Topic Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedTopic('all')}
          className={cn(
            'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
            selectedTopic === 'all'
              ? 'border-accent bg-accent text-white'
              : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
          )}
        >
          All Topics
        </button>
        {COMMUNITY_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => setSelectedTopic(topic)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              selectedTopic === topic
                ? 'border-accent bg-accent text-white'
                : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
            )}
          >
            {topic}
          </button>
        ))}
      </div>

      {/* Posts Feed */}
      {filteredPosts.length === 0 ? (
        <EmptyState
          title="No posts in this topic yet"
          description="Create a local demo post to see how discussions look in this category."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              Create Demo Post
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const showComments = Boolean(expandedComments[post.id]) || post.comments.length > 0
            return (
              <Card key={post.id} className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <span className="font-medium text-ink">{post.authorName}</span>
                    {post.isOwnDemo && <Badge tone="sage">Your Demo Post</Badge>}
                    <span>·</span>
                    <span>{formatDisplayDate(post.createdAt.slice(0, 10), 'MMM d, yyyy')}</span>
                    <Badge tone="blush">{post.topic}</Badge>
                  </div>

                  {post.isOwnDemo && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(post)}
                      aria-label={`Delete post ${post.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-accent" />
                    </Button>
                  )}
                </div>

                <h2 className="mt-3 font-serif text-xl text-ink">{post.title}</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">
                  {post.content}
                </p>

                <div className="mt-4 flex items-center gap-4 border-t border-[var(--bloom-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => toggleCommunityLike(post.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                      post.likedByUser
                        ? 'bg-blush text-accent'
                        : 'text-ink-muted hover:bg-canvas hover:text-ink',
                    )}
                  >
                    <Heart className={cn('h-3.5 w-3.5', post.likedByUser && 'fill-current')} />
                    <span>{post.likes}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-ink-muted hover:bg-canvas hover:text-ink"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>
                      {post.comments.length} comment{post.comments.length === 1 ? '' : 's'}
                    </span>
                  </button>
                </div>

                {/* Comments */}
                {showComments && (
                  <div className="mt-4 space-y-3 rounded-xl bg-canvas/70 p-4">
                    {post.comments.map((cmt) => (
                      <div key={cmt.id} className="border-b border-[var(--bloom-border)] pb-2.5 last:border-none last:pb-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-medium text-ink">{cmt.authorName}</span>
                          <span className="text-ink-muted">
                            {formatDisplayDate(cmt.createdAt.slice(0, 10), 'MMM d')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">{cmt.content}</p>
                      </div>
                    ))}

                    <div className="pt-1">
                      <div className="flex gap-2">
                        <Input
                          placeholder="Write a supportive local comment..."
                          value={commentDrafts[post.id] ?? ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleAddComment(post.id)
                            }
                          }}
                        />
                        <Button
                          size="md"
                          variant="secondary"
                          onClick={() => handleAddComment(post.id)}
                          aria-label="Send comment"
                        >
                          <Send className="h-4 w-4" />
                        </Button>
                      </div>
                      <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                        <input
                          type="checkbox"
                          checked={Boolean(commentAnon[post.id])}
                          onChange={(e) =>
                            setCommentAnon((prev) => ({ ...prev, [post.id]: e.target.checked }))
                          }
                          className="accent-accent"
                        />
                        Post comment as Anonymous Bloom
                      </label>
                    </div>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* Create Post Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Local Demo Post"
        description="Stored locally in this browser for demo purposes only."
      >
        <form onSubmit={handleSubmit(onCreatePost)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="postTopic">Topic Category</FieldLabel>
            <Select id="postTopic" {...register('topic')}>
              {COMMUNITY_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <FieldLabel htmlFor="postTitle">Title</FieldLabel>
            <Input
              id="postTitle"
              placeholder="Share a question or wellness tip..."
              {...register('title')}
            />
            {errors.title && <p className="mt-1 text-xs text-accent">{errors.title.message}</p>}
          </div>

          <div>
            <FieldLabel htmlFor="postContent">Message</FieldLabel>
            <Textarea
              id="postContent"
              placeholder="Write your thoughts..."
              {...register('content')}
            />
            {errors.content && (
              <p className="mt-1 text-xs text-accent">{errors.content.message}</p>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
            <input type="checkbox" {...register('isAnonymous')} className="accent-accent" />
            Display as &ldquo;Anonymous Bloom&rdquo; instead of my preferred name
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Post Locally</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteCommunityPost(deleteTarget.id)
            toast({ title: 'Demo post deleted' })
          }
        }}
        title="Delete Demo Post?"
        description="This removes your demo post from local browser storage."
        confirmLabel="Delete"
      />
    </div>
  )
}
