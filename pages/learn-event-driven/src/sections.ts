import type { ComponentType } from 'react'
import { Brokers } from './sections/Brokers'
import { Cdc } from './sections/Cdc'
import { Channels } from './sections/Channels'
import { Choosing } from './sections/Choosing'
import { Delivery } from './sections/Delivery'
import { Failures } from './sections/Failures'
import { FourPatterns } from './sections/FourPatterns'
import { Meaning } from './sections/Meaning'
import { Ordering } from './sections/Ordering'
import { Pitfalls } from './sections/Pitfalls'
import { Saga } from './sections/Saga'
import { Schemas } from './sections/Schemas'
import { Sources } from './sections/Sources'
import { ThreeQuestions } from './sections/ThreeQuestions'
import { WhyMessages } from './sections/WhyMessages'

export interface Section {
  id: string
  heading: string
  /** Reference part of the page, listed apart in the navigation. */
  isReference?: boolean
  Body: ComponentType
}

/** In reading order; the guide comes first, then the reference. */
export const SECTIONS: Section[] = [
  { id: 'why-messages', heading: 'Why services send messages', Body: WhyMessages },
  { id: 'three-questions', heading: 'One parcel, three questions', Body: ThreeQuestions },
  { id: 'meaning', heading: 'Events, commands and documents', Body: Meaning },
  { id: 'four-patterns', heading: 'Four things called event-driven', Body: FourPatterns },
  { id: 'channels', heading: 'Queues, logs and pub/sub', Body: Channels },
  { id: 'schemas', heading: 'Changing an event’s shape', Body: Schemas },
  { id: 'ordering', heading: 'Ordering and partitions', Body: Ordering },
  { id: 'delivery', heading: 'Lost and duplicate messages', Body: Delivery },
  { id: 'failures', heading: 'Poison messages and overload', Body: Failures },
  { id: 'saga', heading: 'Reroute as a saga', Body: Saga },
  { id: 'cdc', heading: 'Streaming data out of a database', Body: Cdc },
  { id: 'pitfalls', heading: 'Pitfalls', Body: Pitfalls },
  { id: 'brokers', heading: 'The brokers', isReference: true, Body: Brokers },
  {
    id: 'choosing',
    heading: 'Choosing for the parcel system',
    isReference: true,
    Body: Choosing,
  },
  { id: 'sources', heading: 'Sources and versions', isReference: true, Body: Sources },
]
