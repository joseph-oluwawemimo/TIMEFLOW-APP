import { EventModel } from '../types';

export const defaultSundaySchoolEvent: EventModel = {
  id: 'demo-sunday-school-v1',
  name: 'TIMEFLOW DEMO — SUNDAY SCHOOL',
  date: new Date().toISOString().split('T')[0],
  location: 'Main Auditorium & Classrooms',
  description: 'Interactive demonstration event: GOFAMINT Sunday School programme with transitions, nested lessons, and review.',
  notes: 'Ensure all teachers have study manuals ready before Transition to Classes at 09:10 AM.',
  isTemplate: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  items: [
    {
      id: 'ss-1',
      type: 'segment',
      name: 'General Opening & Hymn',
      plannedDuration: 600, // 10 minutes
      isFlexible: false,
      warningThreshold: 120,
      speaker: { name: 'Superintendent', role: 'Opening Leader' },
      notes: 'Hymn #142 from Gospel Hymnal. Ensure opening prayer is concise.'
    },
    {
      id: 'ss-2',
      type: 'transition',
      name: 'Move to Classes',
      plannedDuration: 180, // 3 minutes
      isFlexible: true,
      warningThreshold: 60,
      notes: 'Direct children to Annex Hall and youth to Gallery. Chime bell at 2:30.'
    },
    {
      id: 'ss-3',
      type: 'segment',
      name: 'Class Opening & Attendance',
      plannedDuration: 300, // 5 minutes
      isFlexible: false,
      warningThreshold: 60,
      speaker: { name: 'Class Teachers', role: 'Facilitators' },
      notes: 'Quick roll call and opening prayer in small groups.'
    },
    {
      id: 'ss-4',
      type: 'segment',
      name: 'Review of Previous Lesson',
      plannedDuration: 420, // 7 minutes
      isFlexible: true,
      warningThreshold: 90,
      speaker: { name: 'Class Teachers', role: 'Facilitators' },
      notes: 'Ask 2 recap questions based on last Sunday’s memory verse.'
    },
    {
      id: 'ss-5',
      type: 'segment',
      name: 'Lesson Delivery',
      plannedDuration: 2400, // 40 minutes total
      isFlexible: false,
      warningThreshold: 180,
      speaker: { name: 'Class Teachers', role: 'Facilitators' },
      notes: 'Cover Part 1, Part 2, and Part 3 systematically.',
      children: [
        {
          id: 'ss-5-1',
          type: 'segment',
          name: 'Lesson Part 1: Biblical Foundation',
          plannedDuration: 600, // 10 min
          isFlexible: false,
          warningThreshold: 120,
          notes: 'Read text passage verses 1-8.'
        },
        {
          id: 'ss-5-2',
          type: 'segment',
          name: 'Lesson Part 2: Practical Exposition',
          plannedDuration: 900, // 15 min
          isFlexible: false,
          warningThreshold: 120,
          notes: 'Focus on contemporary life application.'
        },
        {
          id: 'ss-5-3',
          type: 'segment',
          name: 'Lesson Part 3: Overcoming Obstacles',
          plannedDuration: 900, // 15 min
          isFlexible: false,
          warningThreshold: 120,
          notes: 'Discuss case studies and scriptural solutions.'
        }
      ]
    },
    {
      id: 'ss-6',
      type: 'segment',
      name: 'Questions & Small-Group Discussion',
      plannedDuration: 600, // 10 minutes
      isFlexible: true,
      warningThreshold: 120,
      notes: 'Encourage participation from students.'
    },
    {
      id: 'ss-7',
      type: 'transition',
      name: 'Reassemble in Main Hall',
      plannedDuration: 120, // 2 minutes
      isFlexible: true,
      warningThreshold: 30,
      notes: 'All classes return to main auditorium.'
    },
    {
      id: 'ss-8',
      type: 'segment',
      name: 'General Summary & Highlights',
      plannedDuration: 300, // 5 minutes
      isFlexible: true,
      warningThreshold: 60,
      speaker: { name: 'Superintendent', role: 'Coordinator' },
      notes: 'Summarize key takeaways for the entire assembly.'
    },
    {
      id: 'ss-9',
      type: 'segment',
      name: 'Closing Prayer & Transition to Service',
      plannedDuration: 180, // 3 minutes
      isFlexible: false,
      warningThreshold: 60,
      speaker: { name: 'Elder in Charge', role: 'Minister' },
      notes: 'Benediction and hand over to Praise Team.'
    }
  ]
};

export const defaultSundayServiceEvent: EventModel = {
  id: 'template-sunday-service-v1',
  name: 'Sunday Worship Service',
  date: new Date().toISOString().split('T')[0],
  location: 'Sanctuary',
  description: 'Full Sunday morning worship liturgy with praise, sermon, offering, and thanksgiving.',
  notes: 'Live stream audio mix must switch to Pulpit at 10:45 AM.',
  isTemplate: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  items: [
    {
      id: 'srv-1',
      type: 'segment',
      name: 'Opening Prayer & Call to Worship',
      plannedDuration: 300, // 5 min
      isFlexible: false,
      warningThreshold: 60,
      speaker: { name: 'Assisting Minister', role: 'Liturgist' }
    },
    {
      id: 'srv-2',
      type: 'segment',
      name: 'Praise & Worship',
      plannedDuration: 1200, // 20 min
      isFlexible: true,
      warningThreshold: 180,
      speaker: { name: 'Worship Team', role: 'Music Ministry' },
      notes: 'Songs in key of G, D, and C. Transition smoothly into hymn.'
    },
    {
      id: 'srv-3',
      type: 'segment',
      name: 'Choir Ministration',
      plannedDuration: 420, // 7 min
      isFlexible: false,
      warningThreshold: 90,
      speaker: { name: 'Sanctuary Choir', role: 'Ministration' }
    },
    {
      id: 'srv-4',
      type: 'segment',
      name: 'Corporate Intercession',
      plannedDuration: 600, // 10 min
      isFlexible: true,
      warningThreshold: 120,
      speaker: { name: 'Prayer Coordinator', role: 'Minister' }
    },
    {
      id: 'srv-5',
      type: 'segment',
      name: 'Announcements & Welcome',
      plannedDuration: 480, // 8 min
      isFlexible: true,
      warningThreshold: 120,
      speaker: { name: 'Church Secretary', role: 'Secretariat' },
      notes: 'Present video bulletin on main screen.'
    },
    {
      id: 'srv-6',
      type: 'segment',
      name: 'Tithes & Offering',
      plannedDuration: 420, // 7 min
      isFlexible: true,
      warningThreshold: 90,
      speaker: { name: 'Stewardship Deacon', role: 'Deacon' }
    },
    {
      id: 'srv-7',
      type: 'segment',
      name: 'The Word (Sermon)',
      plannedDuration: 2400, // 40 min
      isFlexible: false,
      warningThreshold: 300,
      speaker: { name: 'Senior Pastor', role: 'Preacher', topic: 'Walking in Supernatural Grace' },
      notes: 'Microphone 1. Bible display on screen. Do not flash alerts during altar call.'
    },
    {
      id: 'srv-8',
      type: 'segment',
      name: 'Altar Call & Ministration',
      plannedDuration: 600, // 10 min
      isFlexible: true,
      warningThreshold: 120,
      speaker: { name: 'Senior Pastor', role: 'Preacher' }
    },
    {
      id: 'srv-9',
      type: 'segment',
      name: 'Closing & Benediction',
      plannedDuration: 300, // 5 min
      isFlexible: false,
      warningThreshold: 60,
      speaker: { name: 'Senior Pastor', role: 'Benediction' }
    }
  ]
};

export const defaultConferenceEvent: EventModel = {
  id: 'template-conference-v1',
  name: 'Executive Tech Leadership Summit',
  date: new Date().toISOString().split('T')[0],
  location: 'Grand Ballroom & Virtual Stream',
  description: 'High-precision structured corporate summit with keynotes, rapid panels, and networking breaks.',
  notes: 'Chime stage lighting 2 minutes before keynote conclusion.',
  isTemplate: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  items: [
    {
      id: 'conf-1',
      type: 'segment',
      name: 'Welcome Address & Agenda Briefing',
      plannedDuration: 600, // 10 min
      isFlexible: false,
      warningThreshold: 120,
      speaker: { name: 'Conference Chair', role: 'Host' }
    },
    {
      id: 'conf-2',
      type: 'segment',
      name: 'Keynote Address: Future of AI Systems',
      plannedDuration: 2400, // 40 min
      isFlexible: false,
      warningThreshold: 300,
      speaker: { name: 'Dr. Evelyn Vance', role: 'Chief Scientist', topic: 'Next-Gen Autonomous Architectures' }
    },
    {
      id: 'conf-3',
      type: 'transition',
      name: 'Stage Reset & Panel Seating',
      plannedDuration: 300, // 5 min
      isFlexible: true,
      warningThreshold: 60,
      notes: 'Place 4 handheld mics and water bottles on panel stage.'
    },
    {
      id: 'conf-4',
      type: 'segment',
      name: 'Executive Panel Discussion',
      plannedDuration: 2700, // 45 min
      isFlexible: true,
      warningThreshold: 300,
      speaker: { name: 'Industry Leaders', role: 'Panellists' }
    },
    {
      id: 'conf-5',
      type: 'segment',
      name: 'Audience Q&A',
      plannedDuration: 900, // 15 min
      isFlexible: true,
      warningThreshold: 180,
      notes: 'Mic runners positioned on aisles A and B.'
    },
    {
      id: 'conf-6',
      type: 'segment',
      name: 'Closing Remarks & Networking Reception',
      plannedDuration: 600, // 10 min
      isFlexible: false,
      warningThreshold: 120,
      speaker: { name: 'Conference Chair', role: 'Closing' }
    }
  ]
};

export const quickFiveStepDemoEvent: EventModel = {
  id: 'timeflow-first-run-demo',
  name: 'TRY A DEMO — 5-STEP SERVICE',
  date: new Date().toISOString().split('T')[0],
  location: 'Main Sanctuary / Auditorium',
  description: 'Polished first-run interactive demo: Opening Prayer (1m), Praise & Worship (2m), Announcements (1m), Message (3m), and Closing (1m).',
  isTemplate: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  items: [
    {
      id: 'demo-1',
      type: 'segment',
      name: 'Opening Prayer',
      plannedDuration: 60, // 01:00
      isFlexible: false,
      warningThreshold: 20,
      speaker: { name: 'Minister', role: 'Leader' }
    },
    {
      id: 'demo-2',
      type: 'segment',
      name: 'Praise & Worship',
      plannedDuration: 120, // 02:00
      isFlexible: true,
      warningThreshold: 30,
      speaker: { name: 'Worship Team', role: 'Music Ministry' }
    },
    {
      id: 'demo-3',
      type: 'segment',
      name: 'Announcements',
      plannedDuration: 60, // 01:00
      isFlexible: false,
      warningThreshold: 20,
      speaker: { name: 'Church Secretary', role: 'Announcer' }
    },
    {
      id: 'demo-4',
      type: 'segment',
      name: 'Message',
      plannedDuration: 180, // 03:00
      isFlexible: false,
      warningThreshold: 45,
      speaker: { name: 'Guest Minister', role: 'Preacher' }
    },
    {
      id: 'demo-5',
      type: 'segment',
      name: 'Closing',
      plannedDuration: 60, // 01:00
      isFlexible: false,
      warningThreshold: 20,
      speaker: { name: 'Presiding Pastor', role: 'Benediction' }
    }
  ]
};

