import { ArrowRight, Bookmark, BookOpen, Clock, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { EDUCATION_ARTICLES } from '@/data/educationArticles'
import { useBloomStore } from '@/hooks/useBloomStore'
import { cn } from '@/utils/cn'

const CATEGORIES = [
  'All',
  'Bookmarked',
  'Cycle Science',
  'PMS & Symptoms',
  'Conditions',
  'Hygiene & Care',
  'Irregularity',
] as const

export function LearnPage() {
  const { settings, toggleArticleBookmark } = useBloomStore()
  const { toast } = useToast()

  const [activeCategory, setActiveCategory] = useState<string>('All')
  const [search, setSearch] = useState('')

  const filteredArticles = useMemo(() => {
    return EDUCATION_ARTICLES.filter((article) => {
      if (activeCategory === 'Bookmarked') {
        if (!settings.bookmarkedArticleIds.includes(article.id)) return false
      } else if (activeCategory !== 'All' && article.category !== activeCategory) {
        return false
      }

      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          article.title.toLowerCase().includes(q) ||
          article.summary.toLowerCase().includes(q) ||
          article.category.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [activeCategory, search, settings.bookmarkedArticleIds])

  const handleToggleBookmark = (id: string, title: string) => {
    const wasBookmarked = settings.bookmarkedArticleIds.includes(id)
    toggleArticleBookmark(id)
    toast({
      title: wasBookmarked ? 'Removed from bookmarks' : 'Article bookmarked',
      description: title,
    })
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Learn &amp; Wellness Library</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Evidence-informed educational guides bundled locally—no internet or external APIs
            required.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search guides..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setActiveCategory(category)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeCategory === category
                ? 'border-accent bg-accent text-white'
                : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
            )}
          >
            {category}
            {category === 'Bookmarked' && ` (${settings.bookmarkedArticleIds.length})`}
          </button>
        ))}
      </div>

      {filteredArticles.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No matching articles"
          description="Try another category or clear your search filter."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredArticles.map((article) => {
            const bookmarked = settings.bookmarkedArticleIds.includes(article.id)
            return (
              <Card key={article.id} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="blush">{article.category}</Badge>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                        <Clock className="h-3.5 w-3.5" />
                        {article.readTimeMinutes} min
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(article.id, article.title)}
                        aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark article'}
                        className={cn(
                          'rounded-lg p-1.5 transition-colors',
                          bookmarked
                            ? 'bg-blush text-accent'
                            : 'text-ink-muted hover:bg-canvas hover:text-ink',
                        )}
                      >
                        <Bookmark className={cn('h-4 w-4', bookmarked && 'fill-current')} />
                      </button>
                    </div>
                  </div>

                  <Link to={`/learn/${article.slug}`} className="group block mt-3">
                    <h2 className="font-serif text-2xl text-ink group-hover:text-accent transition-colors">
                      {article.title}
                    </h2>
                  </Link>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{article.summary}</p>
                </div>

                <div className="mt-5 border-t border-[var(--bloom-border)] pt-3">
                  <Link
                    to={`/learn/${article.slug}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
                  >
                    Read guide
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
