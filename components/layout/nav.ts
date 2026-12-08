import {
  LayoutDashboard, FolderOpen, MessageSquare, DollarSign,
  Wrench, Activity, History, Blocks, FileText, Lightbulb, Gift,
  Brain, Settings, Download, Users, ListTodo, Gauge, Radio,
} from 'lucide-react'

type NavEntry = { href: string; label: string; icon: React.ElementType }

export const OVERVIEW: NavEntry = { href: '/', label: 'Overview', icon: LayoutDashboard }

export const NAV_GROUPS: { label: string; items: NavEntry[] }[] = [
  {
    label: 'Sessions',
    items: [
      { href: '/sessions', label: 'Sessions',  icon: MessageSquare   },
      { href: '/live',     label: 'Live',      icon: Radio           },
      { href: '/projects', label: 'Projects',  icon: FolderOpen      },
      { href: '/history',  label: 'History',   icon: History         },
    ],
  },
  {
    label: 'Stats',
    items: [
      { href: '/costs',    label: 'Costs',     icon: DollarSign      },
      { href: '/usage',    label: 'Usage',     icon: Gauge           },
      { href: '/activity', label: 'Activity',  icon: Activity        },
      { href: '/tools',    label: 'Tools',     icon: Wrench          },
      { href: '/insights', label: 'Insights',  icon: Lightbulb       },
      { href: '/wrapped',  label: 'Wrapped',   icon: Gift            },
    ],
  },
  {
    label: 'Claude Code',
    items: [
      { href: '/workspace', label: 'Workspace', icon: Blocks         },
      { href: '/plans',    label: 'Plans',     icon: FileText        },
      { href: '/tasks',    label: 'Tasks',     icon: ListTodo        },
      { href: '/memory',   label: 'Memory',    icon: Brain           },
    ],
  },
  {
    label: 'Share',
    items: [
      { href: '/team',     label: 'Team',      icon: Users           },
      { href: '/export',   label: 'Export',    icon: Download        },
      { href: '/settings', label: 'Settings',  icon: Settings        },
    ],
  },
]

export const NAV: NavEntry[] = [OVERVIEW, ...NAV_GROUPS.flatMap(group => group.items)]
