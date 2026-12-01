import { zodResolver } from '@hookform/resolvers/zod'
import { Edit2, NotebookPen, Plus, Search, Trash2 } from 'lucide-react'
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
import type { JournalEntry, MoodOption } from '@/types/bloom'
import { createId, MOOD_OPTIONS } from '@/utils/constants'
import { formatDisplayDate, toIsoDate } from '@/utils/cycleCalculations'

const journalSchema = z.object({
  title: z.string().min(1, 'Please add a title').max(120),
  content: z.string().min(1, 'Please write your entry').max(4000),
  mood: z.enum(['calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable']),
  date: z.string().min(1, 'Date is required'),
})

type JournalFormValues = z.infer<typeof journalSchema>

export function JournalPage() {
  const { journal, saveJournalEntry, deleteJournalEntry } = useBloomStore()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [moodFilter, setMoodFilter] = useState<string>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<JournalFormValues>({
    resolver: zodResolver(journalSchema),
    defaultValues: {
      title: '',
      content: '',
      mood: 'calm',
      date: toIsoDate(new Date()),
    },
  })

  const openNewModal = () => {
    setEditingEntry(null)
    reset({
      title: '',
      content: '',
      mood: 'calm',
      date: toIsoDate(new Date()),
    })
    setModalOpen(true)
  }

  const openEditModal = (entry: JournalEntry) => {
    setEditingEntry(entry)
    reset({
      title: entry.title,
      content: entry.content,
      mood: entry.mood,
      date: entry.date,
    })
    setModalOpen(true)
  }

  const onSubmit = (values: JournalFormValues) => {
    const now = new Date().toISOString()
    const entry: JournalEntry = {
      id: editingEntry?.id ?? createId('jrn'),
      title: values.title.trim(),
      content: values.content.trim(),
      mood: values.mood as MoodOption,
      date: values.date,
      createdAt: editingEntry?.createdAt ?? now,
      updatedAt: now,
    }
    saveJournalEntry(entry)
    setModalOpen(false)
    toast({
      title: editingEntry ? 'Journal entry updated' : 'Journal entry saved',
      description: formatDisplayDate(entry.date),
    })
  }

  const filteredEntries = useMemo(() => {
    return [...journal]
      .filter((entry) => {
        if (moodFilter !== 'all' && entry.mood !== moodFilter) return false
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase()
          return (
            entry.title.toLowerCase().includes(q) || entry.content.toLowerCase().includes(q)
          )
        }
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [journal, moodFilter, searchQuery])

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Personal Journal</h1>
          <p className="mt-1 text-sm text-ink-muted">
            A private space for reflections, mood notes, and patterns—stored locally on your device.
          </p>
        </div>
        <Button onClick={openNewModal}>
          <Plus className="h-4 w-4" />
          New Entry
        </Button>
      </div>

      {/* Search & Mood Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search journal entries..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select
          aria-label="Filter by mood"
          value={moodFilter}
          onChange={(e) => setMoodFilter(e.target.value)}
          className="sm:w-44"
        >
          <option value="all">All Moods</option>
          {MOOD_OPTIONS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
      </div>

      {/* Entries List */}
      {filteredEntries.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="h-5 w-5" />}
          title={journal.length === 0 ? 'No journal entries yet' : 'No matching entries'}
          description={
            journal.length === 0
              ? 'Write your first reflection to track how you feel across different phases of your cycle.'
              : 'Try a different keyword or clear the mood filter.'
          }
          action={
            journal.length === 0 ? (
              <Button size="sm" onClick={openNewModal}>
                Write First Entry
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('')
                  setMoodFilter('all')
                }}
              >
                Reset Search
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredEntries.map((entry) => {
            const moodLabel = MOOD_OPTIONS.find((m) => m.value === entry.mood)?.label ?? entry.mood
            return (
              <Card key={entry.id} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-muted">
                      {formatDisplayDate(entry.date, 'EEEE, MMM d, yyyy')}
                    </span>
                    <Badge tone="lavender">{moodLabel}</Badge>
                  </div>
                  <h2 className="mt-2 font-serif text-xl text-ink">{entry.title}</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">
                    {entry.content}
                  </p>
                </div>

                <div className="mt-5 flex justify-end gap-2 border-t border-[var(--bloom-border)] pt-3">
                  <Button variant="outline" size="sm" onClick={() => openEditModal(entry)}>
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(entry)}
                    aria-label={`Delete entry ${entry.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-accent" />
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Create/Edit Entry Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingEntry ? 'Edit Journal Entry' : 'New Journal Entry'}
        description="Your entry is saved immediately to browser localStorage."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="journalDate">Date</FieldLabel>
              <Input id="journalDate" type="date" {...register('date')} />
              {errors.date && <p className="mt-1 text-xs text-accent">{errors.date.message}</p>}
            </div>
            <div>
              <FieldLabel htmlFor="journalMood">Mood</FieldLabel>
              <Select id="journalMood" {...register('mood')}>
                {MOOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="journalTitle">Title</FieldLabel>
            <Input
              id="journalTitle"
              placeholder="e.g. Morning energy check-in"
              {...register('title')}
            />
            {errors.title && <p className="mt-1 text-xs text-accent">{errors.title.message}</p>}
          </div>

          <div>
            <FieldLabel htmlFor="journalContent">Reflection</FieldLabel>
            <Textarea
              id="journalContent"
              className="min-h-[140px]"
              placeholder="How are you feeling physically and emotionally today?"
              {...register('content')}
            />
            {errors.content && (
              <p className="mt-1 text-xs text-accent">{errors.content.message}</p>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingEntry ? 'Save Changes' : 'Save Entry'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteJournalEntry(deleteTarget.id)
            toast({ title: 'Journal entry deleted' })
          }
        }}
        title="Delete Journal Entry?"
        description="This permanently removes the entry from your local journal."
        confirmLabel="Delete"
      />
    </div>
  )
}
