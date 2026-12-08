import {
  LayoutDashboard, FolderOpen, MessageSquare, DollarSign,
  Wrench, Activity, History, Blocks, FileText, Lightbulb, Gift,
  Brain, Settings, Download, Users, ListTodo, Gauge, Radio,
} from 'lucide-react'
import { NAV_PAGES, OVERVIEW_PAGE, SETTINGS_PAGE } from '@/lib/nav-pages'

export const PAGE_ICONS: Record<string, React.ElementType> = {
  '/': LayoutDashboard,
  '/sessions': MessageSquare,
  '/live': Radio,
  '/projects': FolderOpen,
  '/history': History,
  '/costs': DollarSign,
  '/usage': Gauge,
  '/activity': Activity,
  '/tools': Wrench,
  '/insights': Lightbulb,
  '/wrapped': Gift,
  '/workspace': Blocks,
  '/plans': FileText,
  '/tasks': ListTodo,
  '/memory': Brain,
  '/team': Users,
  '/export': Download,
  '/settings': Settings,
}

export const NAV = [OVERVIEW_PAGE, ...NAV_PAGES, SETTINGS_PAGE].map(page => ({
  href: page.href,
  label: page.label,
  icon: PAGE_ICONS[page.href],
}))
