export type UserRole = 'citizen' | 'officer' | 'admin';

export interface User {
  id: string;
  name: string;
  fullName?: string;
  email: string;
  role: UserRole;
  phone: string;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  profileImage?: string | null;
  status?: 'active' | 'suspended';
  createdAt?: string;
}

export interface AISummary {
  summary: string;
  category?: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  recommendedDepartment?: string;
  suggestedDepartment?: string;
  severityScore?: number;
  keywords?: string[];
}

export interface AIComplaintAnalysis {
  predictedCategory: string;
  confidence: number;
  recommendedPriority: 'Low' | 'Medium' | 'High' | 'Critical';
  priorityReason: string;
  departmentRecommendation: string;
  departmentMatch?: { id: string; name: string } | null;
  summary: string;
  sentiment: 'Positive' | 'Neutral' | 'Negative';
  needsFastHumanAttention: boolean;
  provider: string;
  model: string;
  analysisTimestamp: string;
  fallbackUsed: boolean;
  duplicateCandidates?: Array<{
    id: string;
    complaintNumber: string;
    title: string;
    category: string;
    status: string;
    similarity: number;
    distanceMeters: number | null;
    reviewStatus: 'PENDING_REVIEW';
  }>;
}

export interface StatusUpdate {
  id: string;
  complaintId: string;
  status: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  eventType?: string;
  visibility?: string;
  remarks?: string | null;
  updatedBy: string;
  timestamp: string;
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
  statusUpdates?: StatusUpdate[];
}

export interface Department {
  id: string;
  name: string;
  description: string;
  color?: string;
}

export interface Notification {
  id: string;
  userId: string;
  title?: string;
  message: string;
  type?: 'status_change' | 'assignment' | 'submission';
  readStatus: boolean;
  createdAt: string;
}
