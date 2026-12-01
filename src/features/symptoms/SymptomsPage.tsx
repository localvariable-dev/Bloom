import { zodResolver } from '@hookform/resolvers/zod'
import { Activity, Edit2, Plus, Search, Trash2 } from 'lucide-react'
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
import type { SymptomRecord, SymptomType } from '@/types/bloom'
import { cn } from '@/utils/cn'
import { createId, SYMPTOM_OPTIONS } from '@/utils/constants'
import { formatDisplayDate, toIsoDate } from '@/utils/cycleCalculations'

const symptomSchema = z.object({
  symptom: z.enum([
    'Cramps',
    'Headaches',
    'Bloating',
    'Acne',
    'Fatigue',
    'Back pain',
    'Nausea',
    'Breast tenderness',
    'Anxiety',
    'Irritability',
    'Mood changes',
    'Sleep quality',
  ]),
  severity: z.number().min(1).max(5),
  date: z.string().min(1, 'Date is required'),
  notes: z.string().max(400).optional(),
})

type SymptomFormValues = z.infer<typeof symptomSchema>

const SEVERITY_LABELS: Record<number, string> = {
  1: 'Very Mild',
  2: 'Mild',
  3: 'Moderate',
  4: 'Strong',
  5: 'Severe',
}

export function SymptomsPage() {
  const { symptoms, saveSymptomRecord, deleteSymptomRecord } = useBloomStore()
  const { toast } = useToast()

  const [filterSymptom, setFilterSymptom] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<SymptomRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SymptomRecord | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<SymptomFormValues>({
    resolver: zodResolver(symptomSchema),
    defaultValues: {
      symptom: 'Cramps',
      severity: 2,
      date: toIsoDate(new Date()),
      notes: '',
    },
  })

  const currentSeverity = watch('severity')

  const openAddModal = (presetSymptom?: SymptomType) => {
    setEditingRecord(null)
    reset({
      symptom: presetSymptom ?? 'Cramps',
      severity: 2,
      date: toIsoDate(new Date()),
      notes: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (record: SymptomRecord) => {
    setEditingRecord(record)
    reset({
      symptom: record.symptom,
      severity: record.severity,
      date: record.date,
      notes: record.notes ?? '',
    })
    setModalOpen(true)
  }

  const onSubmit = (values: SymptomFormValues) => {
    const now = new Date().toISOString()
    const record: SymptomRecord = {
      id: editingRecord?.id ?? createId('sym'),
      symptom: values.symptom,
      severity: values.severity as 1 | 2 | 3 | 4 | 5,
      date: values.date,
      notes: values.notes?.trim() || undefined,
      createdAt: editingRecord?.createdAt ?? now,
      updatedAt: now,
    }
    saveSymptomRecord(record)
    setModalOpen(false)
    toast({
      title: editingRecord ? 'Symptom updated' : 'Symptom logged',
      description: `${record.symptom} (${record.severity}/5) on ${formatDisplayDate(record.date)}.`,
    })
  }

  const filteredSymptoms = useMemo(() => {
    return [...symptoms]
      .filter((item) => {
        if (filterSymptom !== 'all' && item.symptom !== filterSymptom) return false
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase()
          const matchSymptom = item.symptom.toLowerCase().includes(q)
          const matchNotes = (item.notes ?? '').toLowerCase().includes(q)
          return matchSymptom || matchNotes
        }
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [symptoms, filterSymptom, searchQuery])

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Symptom Tracker</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Log physical and emotional symptoms with severity and personal context.
          </p>
        </div>
        <Button onClick={() => openAddModal()}>
          <Plus className="h-4 w-4" />
          Log Symptom
        </Button>
      </div>

      {/* Quick Add Chips */}
      <Card className="p-5">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-ink-muted">
          Quick Log by Symptom
        </p>
        <div className="flex flex-wrap gap-2">
          {SYMPTOM_OPTIONS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => openAddModal(sym)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bloom-border)] bg-raised px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-blush/40"
            >
              <Plus className="h-3 w-3 text-accent" />
              {sym}
            </button>
          ))}
        </div>
      </Card>

      {/* Filters & List */}
      <Card>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <Input
              placeholder="Search symptoms or notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Filter by symptom type"
              value={filterSymptom}
              onChange={(e) => setFilterSymptom(e.target.value)}
              className="sm:w-48"
            >
              <option value="all">All Symptoms</option>
              {SYMPTOM_OPTIONS.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {filteredSymptoms.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title={symptoms.length === 0 ? 'No symptoms logged yet' : 'No matching symptoms'}
            description={
              symptoms.length === 0
                ? 'Start tracking cramps, fatigue, headaches, sleep quality, and mood changes to uncover patterns.'
                : 'Try clearing your search or selecting All Symptoms.'
            }
            action={
              symptoms.length === 0 ? (
                <Button size="sm" onClick={() => openAddModal()}>
                  Log First Symptom
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFilterSymptom('all')
                    setSearchQuery('')
                  }}
                >
                  Clear Filters
                </Button>
              )
            }
          />
        ) : (
          <div className="divide-y divide-[var(--bloom-border)]">
            {filteredSymptoms.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{item.symptom}</span>
                    <Badge tone={item.severity >= 4 ? 'blush' : item.severity === 3 ? 'lavender' : 'sage'}>
                      Severity {item.severity}/5 · {SEVERITY_LABELS[item.severity]}
                    </Badge>
                    <span className="text-xs text-ink-muted">
                      {formatDisplayDate(item.date, 'MMM d, yyyy')}
                    </span>
                  </div>
                  {item.notes && <p className="text-xs text-ink-muted">{item.notes}</p>}
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEditModal(item)}>
                    <Edit2 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.symptom} on ${item.date}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-accent" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRecord ? 'Edit Symptom' : 'Log Symptom'}
        description="Select a symptom, severity level, date, and optional notes."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="symptom">Symptom</FieldLabel>
              <Select id="symptom" {...register('symptom')}>
                {SYMPTOM_OPTIONS.map((sym) => (
                  <option key={sym} value={sym}>
                    {sym}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="symptomDate">Date</FieldLabel>
              <Input id="symptomDate" type="date" {...register('date')} />
              {errors.date && <p className="mt-1 text-xs text-accent">{errors.date.message}</p>}
            </div>
          </div>

          <div>
            <FieldLabel>
              Severity ({currentSeverity}/5 — {SEVERITY_LABELS[Number(currentSeverity)] ?? ''})
            </FieldLabel>
            <div className="grid grid-cols-5 gap-2">
              {([1, 2, 3, 4, 5] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setValue('severity', lvl)}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-medium transition-colors',
                    Number(currentSeverity) === lvl
                      ? 'border-accent bg-accent text-white'
                      : 'border-[var(--bloom-border)] bg-raised text-ink hover:bg-canvas',
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="symptomNotes" optional>
              Notes
            </FieldLabel>
            <Textarea
              id="symptomNotes"
              placeholder="Time of day, triggers, or what helped..."
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingRecord ? 'Save Changes' : 'Save Symptom'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteSymptomRecord(deleteTarget.id)
            toast({ title: 'Symptom deleted' })
          }
        }}
        title="Delete Symptom Record?"
        description="This will remove this symptom entry from your local records."
        confirmLabel="Delete"
      />
    </div>
  )
}
