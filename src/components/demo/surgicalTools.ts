export type SurgicalToolId = 'scalpel' | 'cautery' | 'forceps' | 'suction'

export const SURGICAL_TOOLS: {
  id: SurgicalToolId
  label: string
  short: string
  hint: string
}[] = [
  {
    id: 'scalpel',
    label: 'Scalpel',
    short: 'Cut',
    hint: 'Click on tissue to incise and remove small volumes.',
  },
  {
    id: 'cautery',
    label: 'Electrocautery',
    short: 'Coag',
    hint: 'Click to coagulate—brief thermal flash at the site.',
  },
  {
    id: 'forceps',
    label: 'Forceps',
    short: 'Grasp',
    hint: 'Twin pinch sites for traction and localized separation.',
  },
  {
    id: 'suction',
    label: 'Suction',
    short: 'Clear',
    hint: 'Larger field clearance—simulates aspirating soft tissue.',
  },
]

export const MAX_DISSECTION_CUTS = 28
