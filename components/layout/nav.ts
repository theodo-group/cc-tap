import {
  LayoutDashboard, FolderOpen, MessageSquare, DollarSign,
  Wrench, Activity, History, Blocks, FileText, Lightbulb, Gift,
  Brain, Settings, Download, Users, ListTodo, Gauge, Radio,
} from 'lucide-react'

export const NAV = [
  { href: '/',         label: 'Overview',  icon: LayoutDashboard },
  { href: '/projects', label: 'Projects',  icon: FolderOpen      },
  { href: '/sessions', label: 'Sessions',  icon: MessageSquare   },
  { href: '/live',     label: 'Live',      icon: Radio           },
  { href: '/costs',    label: 'Costs',     icon: DollarSign      },
  { href: '/usage',    label: 'Usage',     icon: Gauge           },
  { href: '/insights', label: 'Insights',  icon: Lightbulb       },
  { href: '/tools',    label: 'Tools',     icon: Wrench          },
  { href: '/activity', label: 'Activity',  icon: Activity        },
  { href: '/history',  label: 'History',   icon: History         },
  { href: '/workspace', label: 'Workspace', icon: Blocks         },
  { href: '/team',     label: 'Team',      icon: Users           },
  { href: '/wrapped',  label: 'Wrapped',   icon: Gift            },
  { href: '/plans',    label: 'Plans',     icon: FileText        },
  { href: '/tasks',    label: 'Tasks',     icon: ListTodo        },
  { href: '/memory',   label: 'Memory',    icon: Brain           },
  { href: '/settings', label: 'Settings',  icon: Settings        },
  { href: '/export',   label: 'Export',    icon: Download        },
]
