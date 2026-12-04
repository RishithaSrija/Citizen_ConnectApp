// Shared UI data types. Persistence and authentication are handled by the
// backend API through the Next.js Route Handler proxy.
import type { AIComplaintAnalysis } from '@/types';
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'officer' | 'admin';
  phone: string;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface AISummary {
  summary: string;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  recommendedDepartment: string;
  keywords: string[];
}

export interface Complaint {
  id: string;
  complaintNumber?: string;
  title: string;
  description: string;
  aiSummary?: AISummary;
  aiAnalysis?: AIComplaintAnalysis | null;
  category: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  department: string;
  departmentId?: string | null;
  assignedOfficer?: { id: string; name: string } | null;
  status: 'Submitted' | 'Acknowledged' | 'Under Review' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed' | 'Rejected';
  location: string;
  latitude: number;
  longitude: number;
  images: string[];
  resolutionEvidence?: string[];
  userId: string;
  userName?: string;
  contactPhone: string;
  contactName?: string;
  contactEmail?: string;
  internalNotes?: string;
  estimatedResolutionTime?: string;
  createdAt: string;
  updatedAt: string;
  statusUpdates?: Array<{ id?: string; complaintId?: string; status: string; previousStatus?: string | null; newStatus?: string | null; eventType?: string; visibility?: string; remarks?: string; timestamp: string; updatedBy: string }>;
}

export interface Department {
  id: string;
  name: string;
  description: string;
  color: string;
}

export interface Notification {
  id: string;
  userId: string;
  message: string;
  type: 'status_change' | 'assignment' | 'submission';
  readStatus: boolean;
  createdAt: string;
}

export interface DBStructure {
  users: User[];
  complaints: Complaint[];
  departments: Department[];
  notifications: Notification[];
}
