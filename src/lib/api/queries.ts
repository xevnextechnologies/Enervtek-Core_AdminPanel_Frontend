"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { api, type Query } from "./client";
import type {
  Device,
  DeviceApprove,
  DeviceStatus,
  DeviceUpdate,
  FirmwareReleaseList,
  GatewayDetailHealth,
  Meter,
  MeterInput,
  MeterModel,
  MeterModelCreate,
  MeterModelDetail,
  MonitoringOverview,
  Organization,
  Page,
  Parameter,
  Register,
  Role,
  RoleAssignment,
  RoleAssignmentInput,
  Site,
  User,
  UserCreate,
  Zone,
  ZoneNode,
} from "./types";

/** The backend's page size limit; used to load whole lists for pickers. */
export const MAX_PAGE = 200;

/** Query keys, so every mutation invalidates exactly what it changed. */
export const keys = {
  organizations: (q?: Query) => ["organizations", q ?? {}] as const,
  organization: (id: string) => ["organization", id] as const,
  sites: (orgId: string, q?: Query) => ["sites", orgId, q ?? {}] as const,
  site: (id: string) => ["site", id] as const,
  zones: (siteId: string) => ["zones", siteId] as const,
  meters: (siteId: string, q?: Query) => ["meters", siteId, q ?? {}] as const,
  meter: (id: string) => ["meter", id] as const,
  devices: (q?: Query) => ["devices", q ?? {}] as const,
  device: (id: string) => ["device", id] as const,
  meterModels: (q?: Query) => ["meter-models", q ?? {}] as const,
  meterModel: (id: string) => ["meter-model", id] as const,
  parameters: ["parameters"] as const,
  roles: ["roles"] as const,
  users: (q?: Query) => ["users", q ?? {}] as const,
  user: (id: string) => ["user", id] as const,
  firmwareReleases: ["firmware-releases"] as const,
  monitoring: ["monitoring"] as const,
  deviceHealth: (id: string, hours: number) => ["device-health", id, hours] as const,
};

function useInvalidate() {
  const qc = useQueryClient();
  return (...prefixes: QueryKey[]) =>
    Promise.all(prefixes.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

// --- Organizations ---------------------------------------------------------------------------

export function useOrganizations(q: Query = {}, enabled = true) {
  return useQuery({
    queryKey: keys.organizations(q),
    queryFn: ({ signal }) => api.get<Page<Organization>>("/organizations", q, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useOrganization(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.organization(id ?? ""),
    queryFn: ({ signal }) => api.get<Organization>(`/organizations/${id}`, undefined, signal),
    enabled: Boolean(id),
  });
}

export function useCreateOrganization() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { name: string; slug?: string }) =>
      api.post<Organization>("/organizations", body),
    onSuccess: () => invalidate(["organizations"]),
  });
}

export function useUpdateOrganization(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Partial<Pick<Organization, "name" | "slug" | "is_active">>) =>
      api.patch<Organization>(`/organizations/${id}`, body),
    onSuccess: () => invalidate(["organizations"], keys.organization(id)),
  });
}

// --- Sites -----------------------------------------------------------------------------------

export function useSites(orgId: string | null | undefined, q: Query = {}) {
  return useQuery({
    queryKey: keys.sites(orgId ?? "", q),
    queryFn: ({ signal }) =>
      api.get<Page<Site>>(`/organizations/${orgId}/sites`, q, signal),
    enabled: Boolean(orgId),
    placeholderData: keepPreviousData,
  });
}

export function useSite(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.site(id ?? ""),
    queryFn: ({ signal }) => api.get<Site>(`/sites/${id}`, undefined, signal),
    enabled: Boolean(id),
  });
}

export type SiteInput = Pick<Site, "name" | "address" | "latitude" | "longitude" | "timezone">;

export function useCreateSite(orgId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: SiteInput) => api.post<Site>(`/organizations/${orgId}/sites`, body),
    onSuccess: () => invalidate(["sites", orgId]),
  });
}

export function useUpdateSite(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Partial<SiteInput & { is_active: boolean }>) =>
      api.patch<Site>(`/sites/${id}`, body),
    onSuccess: (site) => invalidate(["sites", site.organization_id], keys.site(id)),
  });
}

// --- Zones -----------------------------------------------------------------------------------

export function useZones(siteId: string | null | undefined) {
  return useQuery({
    queryKey: keys.zones(siteId ?? ""),
    queryFn: ({ signal }) => api.get<ZoneNode[]>(`/sites/${siteId}/zones`, undefined, signal),
    enabled: Boolean(siteId),
  });
}

export function useCreateZone(siteId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { name: string; parent_zone_id: string | null }) =>
      api.post<Zone>(`/sites/${siteId}/zones`, body),
    onSuccess: () => invalidate(keys.zones(siteId)),
  });
}

export function useUpdateZone(siteId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; parent_zone_id?: string | null }) =>
      api.patch<Zone>(`/zones/${id}`, body),
    onSuccess: () => invalidate(keys.zones(siteId)),
  });
}

export function useDeleteZone(siteId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/zones/${id}`),
    onSuccess: () => invalidate(keys.zones(siteId)),
  });
}

// --- Meters ----------------------------------------------------------------------------------

export function useMeters(siteId: string | null | undefined, q: Query = {}) {
  return useQuery({
    queryKey: keys.meters(siteId ?? "", q),
    queryFn: ({ signal }) => api.get<Page<Meter>>(`/sites/${siteId}/meters`, q, signal),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
  });
}

export function useCreateMeter(siteId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: MeterInput) => api.post<Meter>(`/sites/${siteId}/meters`, body),
    onSuccess: () => invalidate(["meters", siteId]),
  });
}

export function useUpdateMeter(siteId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<MeterInput> & { id: string; is_active?: boolean }) =>
      api.patch<Meter>(`/meters/${id}`, body),
    onSuccess: (meter) => invalidate(["meters", siteId], keys.meter(meter.id)),
  });
}

// --- Devices ---------------------------------------------------------------------------------

export function useDevices(
  q: Query & { status?: DeviceStatus } = {},
  options: { refetchInterval?: number; enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: keys.devices(q),
    queryFn: ({ signal }) => api.get<Page<Device>>("/devices", q, signal),
    placeholderData: keepPreviousData,
    refetchInterval: options.refetchInterval,
    enabled: options.enabled ?? true,
  });
}

export function useDevice(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.device(id ?? ""),
    queryFn: ({ signal }) => api.get<Device>(`/devices/${id}`, undefined, signal),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

function useDeviceMutation<V>(fn: (v: V) => Promise<Device>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (device) => {
      qc.setQueryData(keys.device(device.id), device);
      return qc.invalidateQueries({ queryKey: ["devices"] });
    },
  });
}

export function useApproveDevice(id: string) {
  return useDeviceMutation((body: DeviceApprove) =>
    api.post<Device>(`/devices/${id}/approve`, body),
  );
}

export function useUpdateDevice(id: string) {
  return useDeviceMutation((body: DeviceUpdate) => api.patch<Device>(`/devices/${id}`, body));
}

export function useResetDeviceKey(id: string) {
  return useDeviceMutation(() => api.post<Device>(`/devices/${id}/reset-key`));
}

// --- Firmware (over-the-air updates) ---------------------------------------------------------

/** Releases CI uploaded. Platform-wide admins only (others get 403). */
export function useFirmwareReleases(enabled = true) {
  return useQuery({
    queryKey: keys.firmwareReleases,
    queryFn: ({ signal }) =>
      api.get<FirmwareReleaseList>("/firmware/releases", undefined, signal),
    enabled,
  });
}

export function useRetireRelease() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (releaseId: string) => api.post<void>(`/firmware/releases/${releaseId}/retire`),
    onSuccess: () => invalidate(keys.firmwareReleases),
  });
}

/** After a target change: the device, the lists, the release counts and the monitoring. */
function useFirmwareMutation<V>(fn: (v: V) => Promise<Device>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (device) => {
      qc.setQueryData(keys.device(device.id), device);
      return Promise.all(
        [["devices"], keys.firmwareReleases, keys.monitoring, ["device-health", device.id]].map(
          (queryKey) => qc.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

/** Set (or with null, clear) the version a gateway should run. */
export function useSetFirmwareTarget(deviceId: string) {
  return useFirmwareMutation((version: string | null) =>
    api.put<Device>(`/devices/${deviceId}/firmware-target`, { version }),
  );
}

/**
 * The same for several gateways (the API takes one at a time): every call is made, and
 * each result is reported, so one refusal doesn't stop the others.
 */
export function useAssignFirmware() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ version, deviceIds }: { version: string; deviceIds: string[] }) => {
      const results: { deviceId: string; error: unknown | null }[] = [];
      for (const deviceId of deviceIds) {
        try {
          await api.put<Device>(`/devices/${deviceId}/firmware-target`, { version });
          results.push({ deviceId, error: null });
        } catch (error) {
          results.push({ deviceId, error });
        }
      }
      return results;
    },
    onSettled: () =>
      Promise.all(
        [["devices"], ["device"], keys.firmwareReleases, keys.monitoring].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

/** Let a gateway try its target again after the update failed. */
export function useRetryFirmware(deviceId: string) {
  return useFirmwareMutation(() => api.post<Device>(`/devices/${deviceId}/firmware-retry`));
}

// --- Monitoring ------------------------------------------------------------------------------

/** Fleet health, data intake and quarantine. Refreshed every minute while shown. */
export function useMonitoring(enabled = true) {
  return useQuery({
    queryKey: keys.monitoring,
    queryFn: ({ signal }) => api.get<MonitoringOverview>("/monitoring", undefined, signal),
    refetchInterval: 60_000,
    enabled,
  });
}

export function useDeviceHealth(id: string | null | undefined, hours = 24, enabled = true) {
  return useQuery({
    queryKey: keys.deviceHealth(id ?? "", hours),
    queryFn: ({ signal }) =>
      api.get<GatewayDetailHealth>(`/devices/${id}/health`, { hours }, signal),
    enabled: Boolean(id) && enabled,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}

// --- Meter models ----------------------------------------------------------------------------

export function useMeterModels(q: Query = {}, enabled = true) {
  return useQuery({
    queryKey: keys.meterModels(q),
    queryFn: ({ signal }) => api.get<Page<MeterModel>>("/meter-models", q, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMeterModel(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.meterModel(id ?? ""),
    queryFn: ({ signal }) => api.get<MeterModelDetail>(`/meter-models/${id}`, undefined, signal),
    enabled: Boolean(id),
  });
}

export function useParameters() {
  return useQuery({
    queryKey: keys.parameters,
    queryFn: ({ signal }) => api.get<Parameter[]>("/parameters", undefined, signal),
    staleTime: Infinity, // the catalog only changes with a database migration
  });
}

export function useCreateMeterModel() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: MeterModelCreate) => api.post<MeterModelDetail>("/meter-models", body),
    onSuccess: () => invalidate(["meter-models"]),
  });
}

export function useUpdateMeterModel(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: Partial<Pick<MeterModel, "manufacturer" | "model" | "description" | "max_read_registers">>) =>
      api.patch<MeterModel>(`/meter-models/${id}`, body),
    onSuccess: () => invalidate(["meter-models"], keys.meterModel(id)),
  });
}

export function useReplaceRegisters(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (registers: Register[]) =>
      api.put<Register[]>(`/meter-models/${id}/registers`, { registers }),
    onSuccess: () => invalidate(keys.meterModel(id), ["meter-models"]),
  });
}

// --- Users and roles -------------------------------------------------------------------------

export function useRoles(enabled = true) {
  return useQuery({
    queryKey: keys.roles,
    queryFn: ({ signal }) => api.get<Role[]>("/roles", undefined, signal),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useUsers(q: Query = {}, enabled = true) {
  return useQuery({
    queryKey: keys.users(q),
    queryFn: ({ signal }) => api.get<Page<User>>("/users", q, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useUser(id: string | null | undefined) {
  return useQuery({
    queryKey: keys.user(id ?? ""),
    queryFn: ({ signal }) => api.get<User>(`/users/${id}`, undefined, signal),
    enabled: Boolean(id),
  });
}

export function useCreateUser() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: UserCreate) => api.post<User>("/users", body),
    onSuccess: () => invalidate(["users"]),
  });
}

export function useUpdateUser(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { full_name?: string; is_active?: boolean }) =>
      api.patch<User>(`/users/${id}`, body),
    onSuccess: () => invalidate(["users"], keys.user(id)),
  });
}

export function useAddUserRole(userId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: RoleAssignmentInput) =>
      api.post<RoleAssignment>(`/users/${userId}/roles`, body),
    onSuccess: () => invalidate(["users"], keys.user(userId)),
  });
}

export function useRemoveUserRole(userId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (assignmentId: string) => api.delete(`/user-roles/${assignmentId}`),
    onSuccess: () => invalidate(["users"], keys.user(userId)),
  });
}
