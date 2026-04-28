// ─── Core domain types ────────────────────────────────────────────────────────

export type ProjectStatus = 'active' | 'archived';
export type RevisionStatus = 'draft' | 'issued' | 'archived';

export interface Project {
  id: string;
  client_name: string;
  project_name: string;
  job_ref: string;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
  // Computed (joined)
  revision_count?: number;
  latest_revision?: Revision;
}

export interface Revision {
  id: string;
  project_id: string;
  rev_code: string;               // e.g. "P1", "A", "B", "C"
  description: string;            // what changed in this revision
  bom_snapshot: BomData | null;   // full BOM stored at time of issue
  bom_raw_filename: string | null;
  library_version: string;        // e.g. "2.1"
  status: RevisionStatus;
  parent_rev_id: string | null;   // FK to previous revision
  output_path: string | null;     // Supabase storage URL for generated outputs
  analysis_result: AnalysisResult | null; // cached analyzer output
  created_by: string;
  created_at: string;
  updated_at: string;
  // Joined
  project?: Project;
}

// ─── BOM types ────────────────────────────────────────────────────────────────

export interface BomItem {
  description: string;
  part_number?: string;
  quantity?: number;
  category?: string;
  room?: string;
  role?: string;
  [key: string]: unknown;
}

export interface BomData {
  metadata?: {
    client_name?: string;
    client?: string;
    project_name?: string;
    job_ref?: string;
    quote_ref?: string;
    date?: string;
    revision?: string;
    [key: string]: unknown;
  };
  bill_of_materials?: BomItem[];
  items?: BomItem[];
  rooms?: unknown[];
  [key: string]: unknown;
}

// ─── Analyzer output types ────────────────────────────────────────────────────

export interface AnalysisStats {
  total_items_in_bom: number;
  skipped_items: number;
  device_instances: number;
  unknown_devices: number;
  cables: number;
  lan_drops: number;
  rooms: number;
}

export interface AnalysisDevice {
  id: string;
  room: string;
  label: string;
  manufacturer: string;
  model: string;
  category: string;
  matched: boolean;
  verified: boolean;
  inputs: [string, string][];
  outputs: [string, string][];
  connections: unknown[];
  [key: string]: unknown;
}

export interface CableScheduleItem {
  ref: string;
  cable_type: string;
  from_room: string;
  from_device: string;
  from_port: string;
  to_room: string;
  to_device: string;
  to_port: string;
}

export interface AnalysisResult {
  project: {
    client: string;
    project_name: string;
    job_ref: string;
    date: string;
    revision: string;
    [key: string]: unknown;
  };
  devices: AnalysisDevice[];
  lan_drops: unknown[];
  cable_schedule: CableScheduleItem[];
  scope: {
    rooms: {
      name: string;
      devices: AnalysisDevice[];
      cables: CableScheduleItem[];
      lan_drops: unknown[];
      categories: Record<string, AnalysisDevice[]>;
    }[];
  };
  unknown_items: { description: string; part: string }[];
  stats: AnalysisStats;
}

// ─── Device library types ─────────────────────────────────────────────────────

export interface DeviceLibraryEntry {
  id: string;
  library_version: string;
  label: string;
  manufacturer: string;
  model: string;
  category: string;
  zone: string;
  patterns: string[];
  inputs: [string, string][];
  outputs: [string, string][];
  lan_ports: string[];
  verified: boolean;
  active: boolean;
  has_transformer?: boolean;
}

export interface DeviceLibrary {
  library_version: string;
  source: string;
  last_updated: string;
  devices: DeviceLibraryEntry[];
}

// ─── API response types ───────────────────────────────────────────────────────

export interface ApiResponse<T> {
  data?: T;
  error?: string;
}
