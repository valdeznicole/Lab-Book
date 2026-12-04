import type { ReactNode } from 'react';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import Drawer from '../../../shared/ui/Drawer';

export default function NotificationDrawer({ id, open, onClose, children }: { id: string; open: boolean; onClose: () => void; children: ReactNode }) {
  return <Drawer id={id} title="Notifications" icon={<Bell size={22} className="text-accent" />} open={open} onClose={onClose}
    footer={<Link to="/inbox" onClick={onClose} className="shrink-0 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm font-semibold text-accent hover:bg-chalk">View all notifications</Link>}>
    {children}
  </Drawer>;
}
