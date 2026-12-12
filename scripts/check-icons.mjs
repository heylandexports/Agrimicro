// Dev utility: verifies every lucide-react icon this project imports exists.
// Run with: node scripts/check-icons.mjs
import * as L from 'lucide-react'

const names = [
  'AlertTriangle', 'CheckCircle2', 'XCircle', 'Loader2', 'Volume2', 'Mic', 'Search', 'Info', 'X',
  'LayoutDashboard', 'Sprout', 'Package', 'ShoppingCart', 'Truck', 'CloudSun', 'Users', 'LifeBuoy',
  'Landmark', 'Sparkles', 'Ticket', 'BookOpen', 'Bot', 'QrCode', 'BarChart3', 'Bell', 'User',
  'Settings', 'LogOut', 'Menu', 'IndianRupee', 'TrendingUp', 'Database', 'ShieldCheck', 'MapPin',
  'Plus', 'Trash2', 'Pencil', 'Download', 'Printer', 'Upload', 'ChevronRight', 'Filter', 'Clock',
  'Check', 'Star', 'MessageCircle', 'Heart', 'Send', 'Phone', 'Camera', 'RefreshCw', 'ExternalLink',
  'Eye', 'Copy', 'FileText', 'Wallet', 'Calendar', 'Droplets', 'Wind', 'Sunrise', 'Sunset',
  'Thermometer', 'CloudRain', 'Leaf', 'Tractor', 'HandCoins', 'Receipt', 'SlidersHorizontal', 'Mail',
  'Lock', 'ArrowRight', 'Video', 'Bookmark', 'Share2', 'Flag', 'UserPlus', 'BellRing', 'CircleHelp',
  'Award', 'ClipboardList', 'ChevronDown', 'ChevronLeft', 'Minus', 'CircleAlert', 'CircleCheck',
  'Banknote', 'Scale', 'Megaphone', 'Newspaper', 'Cloud', 'Sun', 'Wheat', 'Milk', 'Flame', 'Snowflake',
  'Trophy', 'Minus',
]

const missing = names.filter((name) => !(name in L))
if (missing.length) {
  console.log('MISSING: ' + missing.join(', '))
  process.exitCode = 1
} else {
  console.log('ALL PRESENT (' + names.length + ' icons checked)')
}
