import { ArrowLeft, Bookmark, CheckCircle2, Clock, ShieldAlert } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { EDUCATION_ARTICLES } from '@/data/educationArticles'
import { useBloomStore } from '@/hooks/useBloomStore'
import { cn } from '@/utils/cn'

export function ArticleDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const { settings, toggleArticleBookmark } = useBloomStore()
  const { toast } = useToast()

  const article = EDUCATION_ARTICLES.find((a) => a.slug === slug)

  if (!article) {
    return (
      <EmptyState
        title="Article not found"
        description="The requested educational guide could not be found."
        action={
          <Link to="/learn">
            <Button size="sm">Back to Library</Button>
          </Link>
        }
      />
    )
  }

  const bookmarked = settings.bookmarkedArticleIds.includes(article.id)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/learn"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Learn Library
        </Link>

        <Button
          variant={bookmarked ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => {
            toggleArticleBookmark(article.id)
            toast({
              title: bookmarked ? 'Bookmark removed' : 'Bookmarked for later',
              description: article.title,
            })
          }}
        >
          <Bookmark className={cn('h-4 w-4', bookmarked && 'fill-current text-accent')} />
          {bookmarked ? 'Bookmarked' : 'Bookmark'}
        </Button>
      </div>

      <Card className="p-6 sm:p-10">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="blush">{article.category}</Badge>
          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
            <Clock className="h-3.5 w-3.5" />
            {article.readTimeMinutes} min read
          </span>
        </div>

        <h1 className="mt-4 font-serif text-3xl leading-tight text-ink sm:text-4xl">
          {article.title}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-muted">{article.summary}</p>

        {/* Key Takeaways */}
        <div className="mt-6 rounded-2xl bg-sage/45 p-5">
          <h2 className="font-serif text-lg text-ink">Key Takeaways</h2>
          <ul className="mt-3 space-y-2">
            {article.keyTakeaways.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm text-ink">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4c7a52]" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Sections */}
        <div className="mt-8 space-y-6">
          {article.sections.map((section) => (
            <section key={section.heading} className="space-y-2.5">
              <h2 className="font-serif text-2xl text-ink">{section.heading}</h2>
              {section.body.map((paragraph, idx) => (
                <p key={idx} className="text-sm leading-relaxed text-ink-muted sm:text-base">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        {/* Medical Disclaimer */}
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-[var(--bloom-border)] bg-canvas/75 p-4 text-xs leading-relaxed text-ink-muted">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>{article.medicalNote}</p>
        </div>
      </Card>
    </div>
  )
}
