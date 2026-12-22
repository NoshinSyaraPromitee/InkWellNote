import { uid, today } from './db'

const col = (name, type, options) => ({ id: uid(), name, type, ...(options ? { options } : {}) })

export const TEMPLATES = [
  { id: 'doc', name: 'Blank document', type: 'doc', desc: 'Markdown, tables, math, media' },
  { id: 'ink', name: 'Ink page', type: 'ink', desc: 'Handwrite with your stylus' },
  { id: 'canvas', name: 'Infinite canvas', type: 'canvas', desc: 'Sketch, mind maps, clips' },
  { id: 'kanban', name: 'Kanban board', type: 'kanban', desc: 'Columns and cards' },
  { id: 'table', name: 'Database table', type: 'table', desc: 'Typed columns, sort, filter' },
  { id: 'pdf', name: 'Annotate a PDF', type: 'pdf', desc: 'Import and write on PDFs' },
  { id: 'scan', name: 'Scan a document', type: 'scan', desc: 'Camera + searchable text' },
  { id: 'meeting', name: 'Meeting notes', type: 'doc', desc: 'Agenda, notes, action items',
    make: () => ({ title: 'Meeting - ' + today(), date: today(), tags: ['meeting'], body:
`## Attendees
- 

## Agenda
1. 

## Notes


## Action items
- [ ] Follow up @${today()}
` }) },
  { id: 'study', name: 'Study guide (Cornell)', type: 'doc', desc: 'Cues, notes, summary',
    make: () => ({ title: 'Study guide', tags: ['study'], body:
`| Cues / Questions | Notes |
|---|---|
| | |
| | |

## Key formulas
$$ $$

## Summary


## Review
- [ ] Revise in 1 day
- [ ] Revise in 7 days
` }) },
  { id: 'lecture', name: 'Lecture notes', type: 'doc', desc: 'Record audio + notes',
    make: () => ({ title: 'Lecture - ' + today(), date: today(), tags: ['lecture'], body:
`**Course:** 
**Topic:** 

> Tip: tap the mic button to record the lecture.

## Notes

` }) },
  { id: 'journal', name: 'Daily journal', type: 'doc', desc: 'Dated entry',
    make: () => ({ title: today(), date: today(), tags: ['journal'], body:
`## Today I'm grateful for


## What happened


## Tomorrow
- [ ] 
` }) },
  { id: 'project', name: 'Project tracker', type: 'table', desc: 'Status, owner, due date',
    make: () => ({ title: 'Project tracker', tags: ['project'], table: {
      columns: [col('Task', 'text'), col('Status', 'select', ['Todo', 'Doing', 'Done']), col('Owner', 'text'),
        col('Due', 'date'), col('Hours', 'number'), col('Done', 'checkbox')],
      rows: [] } }) },
  { id: 'checklist', name: 'Checklist', type: 'doc', desc: 'Quick to-dos',
    make: () => ({ title: 'Checklist', body: '- [ ] \n- [ ] \n- [ ] \n' }) }
]