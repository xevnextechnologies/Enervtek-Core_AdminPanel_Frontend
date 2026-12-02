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
  last_seen_at: ISODate | null;
  last_ip: string | null;
  registered_at: ISODate;
  approved_at: ISODate | null;
  approved_by: UUID | null;
  created_at: ISODate;
  updated_at: ISODate;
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
