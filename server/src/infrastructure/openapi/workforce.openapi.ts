const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const uuid = { type: 'string', format: 'uuid' };
const error = { description: 'Normalized API error', content: { 'application/json': { schema: ref('ApiError') } } };
const errors = { 400: error, 401: error, 403: error, 404: error, 409: error, 503: error };
const idempotency = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
const page = [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } }, { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } }];

function operation(path: string, responseName: string, status: 200 | 201 = 200, body?: string, keyed = false, paged = false) {
  const parameters: unknown[] = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => ({ name: match[1], in: 'path', required: true, schema: uuid }));
  if (keyed) parameters.push(idempotency);
  if (paged) parameters.push(...page);
  return {
    security: [{ bearerAuth: [] }],
    parameters,
    ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: ref(body) } } } } : {}),
    responses: { [status]: { description: 'Workforce result', content: { 'application/json': { schema: ref(responseName) } } }, ...errors },
  };
}

export function buildWorkforceOpenApiPaths(apiRoot: string) {
  const paths: Record<string, Record<string, ReturnType<typeof operation>>> = {};
  const add = (suffix: string, method: string, response: string, status: 200 | 201 = 200, body?: string, keyed = false, paged = false) => {
    const path = `${apiRoot}/workforce${suffix}`;
    paths[path] ??= {};
    paths[path][method] = operation(path, response, status, body, keyed, paged);
  };
  const single = 'WorkforceSingleResponse'; const list = 'WorkforceListResponse'; const paged = 'WorkforcePagedResponse';
  add('/staff', 'get', paged, 200, undefined, false, true);
  add('/staff', 'post', single, 201, 'WorkforceStaffCreate');
  add('/staff/{id}', 'get', single);
  add('/staff/{id}', 'patch', single, 200, 'WorkforceStaffUpdate');
  add('/staff/{id}/deactivate', 'post', single);
  add('/staff/{id}/reactivate', 'post', single);
  add('/staff/{id}/outlets', 'get', list);
  add('/staff/{id}/outlets', 'post', single, 201, 'WorkforceOutletCreate');
  add('/staff/{id}/outlets/{assignmentId}', 'patch', single, 200, 'WorkforceOutletUpdate');
  add('/staff/{id}/outlets/{assignmentId}', 'delete', single);
  for (const catalog of ['departments', 'job-titles']) {
    add(`/${catalog}`, 'get', list);
    add(`/${catalog}`, 'post', single, 201, 'WorkforceCatalogCreate');
    add(`/${catalog}/{id}`, 'patch', single, 200, 'WorkforceCatalogUpdate');
    add(`/${catalog}/{id}`, 'delete', single);
  }
  add('/shifts', 'get', paged, 200, undefined, false, true);
  add('/shifts', 'post', single, 201, 'WorkforceShiftCreate');
  add('/shifts/{id}', 'get', single);
  add('/shifts/{id}', 'patch', single, 200, 'WorkforceShiftUpdate');
  add('/shifts/{id}/deactivate', 'post', single);
  add('/shift-assignments', 'get', paged, 200, undefined, false, true);
  add('/shift-assignments', 'post', single, 201, 'WorkforceAssignmentCreate', true);
  add('/shift-assignments/{id}', 'get', single);
  add('/shift-assignments/{id}', 'patch', single, 200, 'WorkforceAssignmentUpdate');
  for (const action of ['confirm', 'cancel', 'no-show']) add(`/shift-assignments/{id}/${action}`, 'post', single);
  add('/attendance', 'get', paged, 200, undefined, false, true);
  add('/attendance/check-in', 'post', single, 201, 'WorkforceCheckIn', true);
  add('/attendance/check-out', 'post', single, 200, 'WorkforceCheckOut', true);
  add('/attendance/status', 'post', single, 201, 'WorkforceAttendanceStatus', true);
  add('/attendance/{id}', 'get', single);
  add('/attendance/{id}/breaks', 'get', list);
  add('/attendance/{id}/breaks/start', 'post', single, 201, 'WorkforceBreakStart', true);
  add('/attendance/{id}/breaks/{breakId}/end', 'post', single, 200, 'WorkforceBreakEnd', true);
  add('/attendance/{id}/correction', 'patch', single, 200, 'WorkforceCorrection');
  add('/staff/{id}/availability', 'get', list);
  add('/staff/{id}/availability', 'post', single, 201, 'WorkforceAvailabilityCreate');
  add('/staff/{id}/availability/{availabilityId}', 'patch', single, 200, 'WorkforceAvailabilityUpdate');
  add('/staff/{id}/availability/{availabilityId}', 'delete', single);
  const filter = (suffix: string, names: string[]) => {
    const parameters = paths[`${apiRoot}/workforce${suffix}`].get.parameters;
    for (const name of names) parameters.push({ name, in: 'query', schema: name.toLowerCase().includes('date') ? { type: 'string', format: 'date' } : name.endsWith('Id') ? uuid : { type: 'string' } });
  };
  filter('/staff', ['outletId', 'primaryOutletId', 'departmentId', 'jobTitleId', 'employmentType', 'employmentStatus', 'employeeNumber', 'search']);
  filter('/shifts', ['outletId', 'status']);
  filter('/shift-assignments', ['dateFrom', 'dateTo', 'staffId', 'outletId', 'shiftDefinitionId', 'status']);
  filter('/attendance', ['dateFrom', 'dateTo', 'staffId', 'outletId', 'status', 'source']);
  return paths;
}

export function buildWorkforceOpenApiSchemas() {
  const string = { type: 'string' };
  const date = { type: 'string', format: 'date' };
  const timestamp = { type: 'string', format: 'date-time' };
  const minutes = { type: 'integer', minimum: 0 };
  const types = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERN', 'CASUAL'];
  const statuses = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'TERMINATED'];
  const create = (required: string[], properties: Record<string, unknown>) => ({ type: 'object', required, additionalProperties: false, properties });
  const staff = { userId: uuid, primaryOutletId: uuid, firstName: string, lastName: string, displayName: string, phone: string, email: string, joiningDate: date, employmentType: { type: 'string', enum: types }, departmentId: uuid, jobTitleId: uuid, notes: string };
  const shift = { outletId: uuid, name: string, code: string, startTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, endTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, crossesMidnight: { type: 'boolean' }, breakDurationMinutes: minutes, gracePeriodMinutes: minutes, overtimeAfterMinutes: minutes };
  const availability = { dayOfWeek: { type: 'integer', minimum: 0, maximum: 6 }, availableFrom: string, availableTo: string, isAvailable: { type: 'boolean' }, effectiveFrom: date, effectiveTo: date };
  return {
    WorkforceStaff: create(['id', 'userId', 'restaurantId', 'employeeNumber', 'employmentStatus'], { ...staff, id: uuid, restaurantId: uuid, employeeNumber: string, employmentStatus: { type: 'string', enum: statuses } }),
    WorkforceShiftAssignment: create(['id', 'scheduledStartAt', 'scheduledEndAt', 'status'], { id: uuid, scheduledStartAt: timestamp, scheduledEndAt: timestamp, status: { type: 'string', enum: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] } }),
    WorkforceAttendance: create(['id', 'checkInAt', 'scheduledMinutes', 'workedMinutes', 'lateMinutes', 'overtimeMinutes'], { id: uuid, checkInAt: timestamp, checkOutAt: timestamp, scheduledMinutes: minutes, workedMinutes: minutes, lateMinutes: minutes, earlyLeaveMinutes: minutes, overtimeMinutes: minutes, totalBreakMinutes: minutes, status: { type: 'string', enum: ['PRESENT', 'LATE', 'EARLY_LEAVE', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'OFF_DAY', 'CORRECTED'] } }),
    WorkforceSingleResponse: { type: 'object', required: ['data'], properties: { data: { type: 'object' } } },
    WorkforceListResponse: { type: 'object', required: ['data'], properties: { data: { type: 'array', items: { type: 'object' } } } },
    WorkforcePagedResponse: { type: 'object', required: ['data', 'pagination'], properties: { data: { type: 'array', items: { type: 'object' } }, pagination: ref('Pagination') } },
    WorkforceStaffCreate: create(['userId', 'primaryOutletId', 'firstName', 'lastName', 'joiningDate', 'employmentType'], staff),
    WorkforceStaffUpdate: create([], { ...staff, employmentStatus: { type: 'string', enum: statuses } }),
    WorkforceOutletCreate: create(['outletId', 'startDate'], { outletId: uuid, startDate: date, endDate: date, isPrimary: { type: 'boolean' } }),
    WorkforceOutletUpdate: create([], { endDate: date, isPrimary: { type: 'boolean' }, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } }),
    WorkforceCatalogCreate: create(['name', 'code'], { name: string, code: string }),
    WorkforceCatalogUpdate: create([], { name: string, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] } }),
    WorkforceShiftCreate: create(['name', 'code', 'startTime', 'endTime', 'crossesMidnight'], shift),
    WorkforceShiftUpdate: create([], shift),
    WorkforceAssignmentCreate: create(['staffProfileId', 'outletId', 'shiftDefinitionId', 'workDate'], { staffProfileId: uuid, outletId: uuid, shiftDefinitionId: uuid, workDate: date, notes: string }),
    WorkforceAssignmentUpdate: create(['notes'], { notes: string }),
    WorkforceCheckIn: create(['staffProfileId', 'outletId', 'source'], { staffProfileId: uuid, outletId: uuid, shiftAssignmentId: uuid, checkInAt: timestamp, source: { type: 'string', enum: ['MANUAL', 'STAFF', 'ADMIN', 'IMPORT'] }, notes: string }),
    WorkforceCheckOut: create(['attendanceId'], { attendanceId: uuid, checkOutAt: timestamp }),
    WorkforceAttendanceStatus: create(['staffProfileId', 'outletId', 'attendanceDate', 'status'], { staffProfileId: uuid, outletId: uuid, attendanceDate: date, status: { type: 'string', enum: ['ABSENT', 'HALF_DAY', 'ON_LEAVE', 'OFF_DAY'] }, notes: string }),
    WorkforceBreakStart: create(['type'], { type: { type: 'string', enum: ['MEAL', 'REST', 'OTHER'] }, breakStartAt: timestamp }),
    WorkforceBreakEnd: create([], { breakEndAt: timestamp }),
    WorkforceCorrection: create(['reason'], { reason: string, checkInAt: timestamp, checkOutAt: timestamp, totalBreakMinutes: minutes }),
    WorkforceAvailabilityCreate: create(['dayOfWeek', 'isAvailable', 'effectiveFrom'], availability),
    WorkforceAvailabilityUpdate: create([], availability),
  };
}