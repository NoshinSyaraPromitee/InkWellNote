import { niceDay } from './text'
import { uid, today } from './db'

const col = (name, type, options) => ({ id: uid(), name, type, ...(options ? { options } : {}) })

export const TEMPLATES = [
  { id: 'doc', name: 'Blank page', type: 'doc' },
  { id: 'checklist', name: 'Checklist', type: 'doc',
    make: () => ({ title: 'Checklist', body: '- [ ] \n- [ ] \n- [ ] \n' }) },
  { id: 'canvas', name: 'Mind map', type: 'canvas' },
  { id: 'kanban', name: 'Kanban board', type: 'kanban' },
  { id: 'table', name: 'Database table', type: 'table' },
  { id: 'pdf', name: 'Annotate a PDF', type: 'pdf' },
  { id: 'scan', name: 'Scan a document', type: 'scan' },
  { id: 'meeting', name: 'Meeting notes', type: 'doc',
    make: () => ({ title: 'Meeting, ' + niceDay(today()), date: today(), tags: ['meeting'], body:
`## Attendees
- 

## Agenda
1. 

## Notes


## Action items
- [ ] Follow up @${today()}
` }) },
  { id: 'study', name: 'Study guide (Cornell)', type: 'doc',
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
  { id: 'lecture', name: 'Lecture notes', type: 'doc',
    make: () => ({ title: 'Lecture, ' + niceDay(today()), date: today(), tags: ['lecture'], body:
`**Course:** 
**Topic:** 

> Tip: tap the mic button to record the lecture.

## Notes

` }) },
  { id: 'journal', name: 'Daily journal', type: 'doc',
    make: () => ({ title: niceDay(today()), date: today(), tags: ['journal'], body:
`## Today I'm grateful for


## What happened


## Tomorrow
- [ ] 
` }) },
  { id: 'project', name: 'Project tracker', type: 'table',
    make: () => ({ title: 'Project tracker', tags: ['project'], table: {
      columns: [col('Task', 'text'), col('Status', 'select', ['Todo', 'Doing', 'Done']), col('Owner', 'text'),
        col('Due', 'date'), col('Hours', 'number'), col('Done', 'checkbox')],
      rows: [] } }) }
]
