const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const uuid = { type: 'string', format: 'uuid' };
const date = { type: 'string', format: 'date' };
const decimal = { type: 'string', pattern: '^(0|[1-9][0-9]*)(\\.[0-9]{1,4})?$' };
const error = { description: 'Normalized error', content: { 'application/json': { schema: ref('ApiError') } } };
const errors = { 400: error, 401: error, 403: error, 404: error, 409: error, 500: error, 503: error };
const key = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', maxLength: 120 } };
const pagination = [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } }, { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } }];
const schema = (required: string[], properties: Record<string, unknown>) => ({ type: 'object', required, properties, additionalProperties: false });

export function buildWorkforceLeaveOpenApiPaths(apiRoot: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  function add(suffix: string, method: string, response: 'WorkforceLeaveSingle' | 'WorkforceLeavePaged', body?: string, keyed = false, filters: string[] = []) {
    const path = `${apiRoot}/workforce${suffix}`;
    const parameters: unknown[] = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => ({ name: match[1], in: 'path', required: true, schema: uuid }));
    if (keyed) parameters.push(key);
    if (response === 'WorkforceLeavePaged') parameters.push(...pagination, ...filters.map((name) => ({ name, in: 'query', schema: name.endsWith('Id') ? uuid : name.toLowerCase().includes('date') ? date : { type: 'string' } })));
    const status = method === 'post' && !suffix.endsWith('/submit') && !suffix.endsWith('/approve') && !suffix.endsWith('/reject') && !suffix.endsWith('/cancel') && !suffix.endsWith('/deactivate') ? 201 : 200;
    paths[path] ??= {};
    paths[path][method] = { security: [{ bearerAuth: [] }], parameters, ...(body ? { requestBody: { required: true, content: { 'application/json': { schema: ref(body) } } } } : {}), responses: { [status]: { description: 'Workforce Leave response', content: { 'application/json': { schema: ref(response) } } }, ...errors } };
  }
  for (const [name, create, update, filters] of [
    ['leave-types', 'WorkforceLeaveTypeCreate', 'WorkforceLeaveTypeUpdate', ['status']],
    ['leave-policies', 'WorkforceLeavePolicyCreate', 'WorkforceLeavePolicyUpdate', ['leaveTypeId', 'status']],
  ] as const) {
    add(`/${name}`, 'get', 'WorkforceLeavePaged', undefined, false, [...filters]);
    add(`/${name}`, 'post', 'WorkforceLeaveSingle', create);
    add(`/${name}/{id}`, 'get', 'WorkforceLeaveSingle');
    add(`/${name}/{id}`, 'patch', 'WorkforceLeaveSingle', update);
    add(`/${name}/{id}/deactivate`, 'post', 'WorkforceLeaveSingle');
  }
  add('/leave-balances', 'get', 'WorkforceLeavePaged', undefined, false, ['staffId', 'leaveTypeId', 'year', 'status']);
  add('/leave-balances', 'post', 'WorkforceLeaveSingle', 'WorkforceLeaveBalanceCreate', true);
  add('/leave-balances/{id}', 'get', 'WorkforceLeaveSingle');
  add('/leave-balances/{id}', 'patch', 'WorkforceLeaveSingle', 'WorkforceLeaveBalanceUpdate', true);
  add('/leave-requests', 'get', 'WorkforceLeavePaged', undefined, false, ['staffId', 'outletId', 'leaveTypeId', 'status', 'dateFrom', 'dateTo']);
  add('/leave-requests', 'post', 'WorkforceLeaveSingle', 'WorkforceLeaveRequestCreate', true);
  add('/leave-requests/{id}', 'get', 'WorkforceLeaveSingle');
  add('/leave-requests/{id}', 'patch', 'WorkforceLeaveSingle', 'WorkforceLeaveRequestUpdate');
  for (const action of ['submit', 'approve', 'reject', 'cancel']) add(`/leave-requests/{id}/${action}`, 'post', 'WorkforceLeaveSingle', ['reject', 'cancel'].includes(action) ? 'WorkforceLeaveReason' : undefined, true);
  add('/holidays', 'get', 'WorkforceLeavePaged', undefined, false, ['outletId', 'dateFrom', 'dateTo', 'holidayType', 'status']);
  add('/holidays', 'post', 'WorkforceLeaveSingle', 'WorkforceHolidayCreate', true);
  add('/holidays/{id}', 'get', 'WorkforceLeaveSingle');
  add('/holidays/{id}', 'patch', 'WorkforceLeaveSingle', 'WorkforceHolidayUpdate');
  add('/holidays/{id}', 'delete', 'WorkforceLeaveSingle');
  add('/workday-rules', 'get', 'WorkforceLeavePaged', undefined, false, ['outletId', 'status']);
  add('/workday-rules', 'post', 'WorkforceLeaveSingle', 'WorkforceWorkdayCreate');
  add('/workday-rules/{id}', 'get', 'WorkforceLeaveSingle');
  add('/workday-rules/{id}', 'patch', 'WorkforceLeaveSingle', 'WorkforceWorkdayUpdate');
  add('/workday-rules/{id}', 'delete', 'WorkforceLeaveSingle');
  add('/shift-assignments/override', 'post', 'WorkforceLeaveSingle', 'WorkforceScheduleOverride', true);
  add('/calendar', 'get', 'WorkforceLeavePaged', undefined, false, ['dateFrom', 'dateTo', 'outletId', 'staffId']);
  return paths;
}

export function buildWorkforceLeaveOpenApiSchemas() {
  const text = { type: 'string' }; const flag = { type: 'boolean' }; const nonnegative = { type: 'integer', minimum: 0 };
  const type = { code: text, name: text, description: text, isPaid: flag, requiresApproval: flag, allowHalfDay: flag, allowHourly: flag, requiresReason: flag, maxConsecutiveDays: nonnegative };
  const policy = { leaveTypeId: uuid, annualAllocation: decimal, carryForwardAllowed: flag, maxCarryForwardDays: decimal, allowNegativeBalance: flag, minNoticeDays: nonnegative, maxConsecutiveDays: nonnegative, effectiveFrom: date, effectiveTo: date };
  const balance = { staffProfileId: uuid, leaveTypeId: uuid, year: { type: 'integer' }, allocatedDays: decimal, carriedForwardDays: decimal, usedDays: decimal, pendingDays: decimal, availableDays: decimal };
  const request = { staffProfileId: uuid, outletId: uuid, leaveTypeId: uuid, startDate: date, endDate: date, startTime: text, endTime: text, isHalfDay: flag, reason: text };
  const holiday = { outletId: uuid, name: text, holidayDate: date, holidayType: { type: 'string', enum: ['PUBLIC', 'RESTAURANT', 'OUTLET', 'OPTIONAL', 'OTHER'] }, description: text };
  const workday = { outletId: uuid, dayOfWeek: { type: 'integer', minimum: 0, maximum: 6 }, isWorkingDay: flag, defaultShiftDefinitionId: uuid };
  return {
    WorkforceLeaveType: schema(['id', 'code', 'restaurantId'], { id: uuid, restaurantId: uuid, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, ...type }),
    WorkforceLeavePolicy: schema(['id', 'restaurantId', 'leaveTypeId'], { id: uuid, restaurantId: uuid, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, ...policy }),
    WorkforceLeaveBalance: schema(['id', 'availableDays'], { id: uuid, ...balance }),
    WorkforceLeaveRequest: schema(['id', 'status', 'durationDays'], { id: uuid, status: { type: 'string', enum: ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] }, durationDays: decimal, durationMinutes: nonnegative, reviewedAt: { type: 'string', format: 'date-time' }, reviewedByUserId: uuid, rejectionReason: text, cancellationReason: text, ...request }),
    WorkforceHoliday: schema(['id', 'holidayDate'], { id: uuid, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, ...holiday }),
    WorkforceWorkdayRule: schema(['id', 'dayOfWeek', 'isWorkingDay'], { id: uuid, status: { type: 'string', enum: ['ACTIVE', 'INACTIVE'] }, ...workday }),
    WorkforceCalendarEvent: schema(['id', 'type', 'start', 'end', 'status', 'sourceId'], { id: uuid, sourceId: uuid, type: { type: 'string', enum: ['SHIFT', 'LEAVE', 'HOLIDAY', 'AVAILABILITY', 'ATTENDANCE'] }, start: text, end: text, status: text, staffId: uuid, outletId: uuid }),
    WorkforceLeaveSingle: { type: 'object', required: ['data'], properties: { data: { type: 'object' } } },
    WorkforceLeavePaged: { type: 'object', required: ['data', 'pagination'], properties: { data: { type: 'array', items: { type: 'object' } }, pagination: ref('Pagination') } },
    WorkforceLeaveTypeCreate: schema(['code', 'name', 'isPaid', 'requiresApproval', 'allowHalfDay', 'allowHourly', 'requiresReason'], type),
    WorkforceLeaveTypeUpdate: schema([], type),
    WorkforceLeavePolicyCreate: schema(['leaveTypeId', 'annualAllocation', 'carryForwardAllowed', 'maxCarryForwardDays', 'allowNegativeBalance', 'minNoticeDays', 'effectiveFrom'], policy),
    WorkforceLeavePolicyUpdate: schema([], policy),
    WorkforceLeaveBalanceCreate: schema(['staffProfileId', 'leaveTypeId', 'year', 'allocatedDays'], balance),
    WorkforceLeaveBalanceUpdate: schema([], { allocatedDays: decimal, carriedForwardDays: decimal }),
    WorkforceLeaveRequestCreate: schema(['staffProfileId', 'leaveTypeId', 'startDate', 'endDate'], request),
    WorkforceLeaveRequestUpdate: schema([], request),
    WorkforceLeaveReason: schema(['reason'], { reason: text }),
    WorkforceHolidayCreate: schema(['name', 'holidayDate', 'holidayType'], holiday),
    WorkforceHolidayUpdate: schema([], holiday),
    WorkforceWorkdayCreate: schema(['dayOfWeek', 'isWorkingDay'], workday),
    WorkforceWorkdayUpdate: schema([], workday),
    WorkforceScheduleOverride: schema(['staffProfileId', 'outletId', 'shiftDefinitionId', 'workDate', 'reason'], { staffProfileId: uuid, outletId: uuid, shiftDefinitionId: uuid, workDate: date, reason: text, notes: text }),
  };
}