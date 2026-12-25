/**
 * Types mirroring enervtek-core's response and request schemas
 * (enervtek-core/src/enervtek_core/schemas). Keep them in step with the backend.
 */

export type UUID = string;
export type ISODate = string;

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

// --- Me ------------------------------------------------------------------------------------

export interface MeRole {
  role: string;
  scope: string;
  organization_id: UUID | null;
  site_id: UUID | null;
}

export interface Me {
  id: UUID;
  email: string;
  full_name: string;
  is_active: boolean;
  roles: MeRole[];
  permissions: string[];
}

// --- Organizations / sites / zones ---------------------------------------------------------

export interface Organization {
  id: UUID;
  name: string;
  slug: string;
  is_active: boolean;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Site {
  id: UUID;
  organization_id: UUID;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  timezone: string;
  is_active: boolean;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface Zone {
  id: UUID;
  site_id: UUID;
  parent_zone_id: UUID | null;
  name: string;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface ZoneNode extends Zone {
  children: ZoneNode[];
}

// --- Devices -------------------------------------------------------------------------------

export type DeviceStatus = "pending" | "active" | "disabled";
export const BAUD_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200] as const;
export const PARITIES = { N: "None", E: "Even", O: "Odd" } as const;
export type Parity = keyof typeof PARITIES;

export interface Device {
  id: UUID;
  hardware_id: string;
  name: string | null;
  status: DeviceStatus;
  /** False after a key reset, until the device registers again. */
  has_key: boolean;
  organization_id: UUID | null;
  site_id: UUID | null;
  read_interval_ms: number;
  upload_interval_ms: number;
  baud_rate: number;
  parity: Parity;
  data_bits: 7 | 8;
  stop_bits: 1 | 2;
  modbus_timeout_ms: number;
  firmware_version: string | null;
  /** The firmware build the gateway reports (esp32dev, esp32dev-w5500); null: no OTA. */
  board: string | null;
  /** The version an admin wants it to run; null: left alone. */
  firmware_target: string | null;
  /** Raised by every new target and every retry. */
  firmware_attempt: number;
  /** The gateway's last report about updating. */
  ota_status: OtaStatus | null;
  ota_status_at: ISODate | null;
  last_seen_at: ISODate | null;
  last_ip: string | null;
  registered_at: ISODate;
  approved_at: ISODate | null;
  approved_by: UUID | null;
  created_at: ISODate;
  updated_at: ISODate;
}

/** enervtek-core OtaStatusIn: what the gateway reports about updating itself. */
export const OTA_STATES = [
  "idle",
  "waiting",
  "downloading",
  "installed",
  "trial",
  "ok",
  "failed",
  "rolled_back",
] as const;
export type OtaState = (typeof OTA_STATES)[number];

export interface OtaStatus {
  state: OtaState;
  target?: string;
  attempt?: number;
  failed_version?: string;
  error?: string;
}

export interface DeviceSettings {
  read_interval_ms?: number;
  upload_interval_ms?: number;
  baud_rate?: number;
  parity?: Parity;
  data_bits?: 7 | 8;
  stop_bits?: 1 | 2;
  modbus_timeout_ms?: number;
}

export interface DeviceApprove extends DeviceSettings {
  organization_id: UUID;
  site_id: UUID;
  name?: string | null;
}

export interface DeviceUpdate extends DeviceSettings {
  name?: string | null;
  status?: "active" | "disabled";
}

// --- Meter models --------------------------------------------------------------------------

export const DATA_TYPES = [
  "int16",
  "uint16",
  "int32",
  "uint32",
  "float32",
  "int64",
  "uint64",
  "float64",
] as const;
export type DataType = (typeof DATA_TYPES)[number];
export const REGISTER_WIDTH: Record<DataType, number> = {
  int16: 1,
  uint16: 1,
  int32: 2,
  uint32: 2,
  float32: 2,
  int64: 4,
  uint64: 4,
  float64: 4,
};
export const RATIOS = { none: "None", ct: "CT", pt: "PT", ct_pt: "CT × PT" } as const;
export type Ratio = keyof typeof RATIOS;
export type ByteOrder = "big" | "little";

export interface Parameter {
  code: string;
  name: string;
  unit: string | null;
  category: string;
  group_no: number;
  phase_scope: "all" | "three_phase";
  is_required: boolean;
  sort_order: number;
}

export interface Register {
  parameter_code: string;
  function_code: 3 | 4;
  address: number;
  data_type: DataType;
  word_order: ByteOrder;
  byte_order: ByteOrder;
  scale: number;
  ratio: Ratio;
}

export interface MeterModel {
  id: UUID;
  manufacturer: string;
  model: string;
  description: string | null;
  max_read_registers: number;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface MeterModelDetail extends MeterModel {
  registers: Register[];
}

export interface MeterModelCreate {
  manufacturer: string;
  model: string;
  description?: string | null;
  max_read_registers: number;
  registers: Register[];
}

// --- Meters --------------------------------------------------------------------------------

export type PhaseType = "single" | "three";
export const METER_ROLES = {
  main_incomer: "Main incomer",
  sub_meter: "Sub-meter",
  solar: "Solar",
  generator: "Generator",
  other: "Other",
} as const;
export type MeterRole = keyof typeof METER_ROLES;

export interface Meter {
  id: UUID;
  organization_id: UUID;
  site_id: UUID;
  zone_id: UUID | null;
  device_id: UUID | null;
  modbus_slave_id: number | null;
  meter_model_id: UUID;
  name: string | null;
  serial_number: string | null;
  phase_type: PhaseType;
  ct_ratio: number;
  pt_ratio: number;
  role: MeterRole;
  parent_meter_id: UUID | null;
  is_active: boolean;
  installed_at: ISODate | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface MeterInput {
  meter_model_id: UUID;
  phase_type: PhaseType;
  name: string | null;
  serial_number: string | null;
  zone_id: UUID | null;
  device_id: UUID | null;
  modbus_slave_id: number | null;
  ct_ratio: number;
  pt_ratio: number;
  role: MeterRole;
  parent_meter_id: UUID | null;
  installed_at: ISODate | null;
}

// --- Users and roles -----------------------------------------------------------------------

export interface Role {
  id: UUID;
  code: string;
  name: string;
  description: string | null;
  scope: "global" | "tenant";
  is_builtin: boolean;
  permissions: string[];
}

export interface RoleAssignment {
  id: UUID;
  role: string;
  role_name: string;
  scope: "global" | "tenant";
  organization_id: UUID | null;
  site_id: UUID | null;
  created_at: ISODate;
}

export interface RoleAssignmentInput {
  role: string;
  organization_id?: UUID | null;
  site_id?: UUID | null;
}

export interface User {
  id: UUID;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: ISODate;
  updated_at: ISODate;
  roles: RoleAssignment[];
}

export interface UserCreate {
  email: string;
  full_name: string;
  roles: RoleAssignmentInput[];
  initial_password?: string;
}

// --- Firmware (over-the-air updates) -------------------------------------------------------

export interface FirmwareRelease {
  id: UUID;
  version: string;
  board: string;
  size: number;
  sha256: string;
  git_sha: string | null;
  created_at: ISODate;
  retired_at: ISODate | null;
  /** Gateways whose target is this release. */
  targeted_by: number;
  /** Gateways that report running this version (on this board). */
  running_on: number;
}

export interface FirmwareReleaseList {
  items: FirmwareRelease[];
}

// --- Monitoring ----------------------------------------------------------------------------

export type Severity = "critical" | "warning" | "info";
export type Connectivity = "online" | "late" | "offline" | "never";

export interface Issue {
  /** offline, late, never_seen, no_meters, upload_backlog, weak_signal, low_memory,
   * meters_failing, frequent_restarts, update_failed, updating, update_pending,
   * quarantined_data */
  code: string;
  severity: Severity;
  message: string;
}

export interface GatewayHealth {
  id: UUID;
  hardware_id: string;
  name: string | null;
  organization_id: UUID | null;
  site_id: UUID | null;
  site_name: string | null;
  read_interval_ms: number;
  upload_interval_ms: number;
  last_seen_at: ISODate | null;
  connectivity: Connectivity;
  /** The worst issue; null: all good. */
  severity: Severity | null;
  issues: Issue[];
  firmware_version: string | null;
  firmware_target: string | null;
  board: string | null;
  ota_state: OtaState | null;
  meter_count: number;
  meters_failing: number;
  /** Its latest health report (last 24 h). */
  report_at: ISODate | null;
  rssi_dbm: number | null;
  free_heap_bytes: number | null;
  buffered_readings: number | null;
  uptime_s: number | null;
  restarts_24h: number;
  quarantined: number;
}

export interface IngestStatus {
  consumer: { enabled: boolean; subscribed: boolean; sessions: number };
  window_start: ISODate;
  window_end: ISODate;
  readings_in_window: number;
  expected_in_window: number;
  last_reading_received_at: ISODate | null;
  last_device_contact_at: ISODate | null;
}

export interface QuarantineStatus {
  unresolved: number;
  received_24h: number;
  by_reason: { reason: string; count: number; last_received_at: ISODate }[];
}

export interface MonitoringOverview {
  generated_at: ISODate;
  devices: {
    pending: number;
    active: number;
    disabled: number;
    online: number;
    late: number;
    offline: number;
    never_seen: number;
    critical: number;
    warning: number;
    healthy: number;
  };
  /** Gateways per issue code. */
  issue_counts: Record<string, number>;
  /** Every active gateway in scope, those needing attention first. */
  gateways: GatewayHealth[];
  /** Platform-wide admins only. */
  ingest: IngestStatus | null;
  quarantine: QuarantineStatus | null;
}

export interface MeterHealth {
  slave_id: number;
  /** null: the gateway reports it, but it isn't linked any more. */
  meter_id: UUID | null;
  name: string | null;
  /** The last read worked; null: not tried yet. */
  ok: boolean | null;
  error_count: number | null;
  last_error: string | null;
}

export interface HealthPoint {
  time: ISODate;
  rssi_dbm: number | null;
  free_heap_bytes: number | null;
  buffered_readings: number | null;
  uptime_s: number | null;
}

export interface GatewayDetailHealth {
  gateway: GatewayHealth;
  meters: MeterHealth[];
  meter_report_at: ISODate | null;
  /** Oldest first, at most 240 points. */
  history: HealthPoint[];
  /** Unresolved quarantine rows per reason. */
  quarantine: Record<string, number>;
}
