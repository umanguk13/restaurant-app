import { Op, QueryTypes, Sequelize, Transaction } from 'sequelize';
import { AppError } from '../../../shared/errors/app-error';
import { UserModel } from '../../access/infrastructure/models';
import { OutletModel, RestaurantModel, WorkspaceModel } from '../../tenancy/infrastructure/models';
import { createAuditService } from '../../audit/application/audit-service';
import { SequelizeAuditLogRepository } from '../../audit/infrastructure/repositories';
import { WorkforceModels } from '../infrastructure/models';

export interface WorkforceActor { organizationId: string; workspaceId: string; restaurantId: string; outletId?: string | null; userId: string; sessionId?: string | null; requestId?: string | null; }
type Values = Record<string, unknown>;
const auditService = createAuditService(new SequelizeAuditLogRepository());

export function workforceError(message: string, status = 400): never {
  throw new AppError(status === 404 ? 'NOT_FOUND' : status === 409 ? 'RESOURCE_CONFLICT' : 'VALIDATION_ERROR', message, status);
}

export function view(row: { toJSON(): unknown }): Values { return row.toJSON() as Values; }

export function createStaffService(sequelize: Sequelize, models: WorkforceModels) {
  async function audit(actor: WorkforceActor, action: 'CREATE' | 'UPDATE' | 'DELETE', resourceType: string, resourceId: string, transaction: Transaction, beforeState?: Values, afterState?: Values, outletId?: string | null): Promise<void> {
    await auditService.record({ organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, outletId: outletId ?? null, actorType: 'USER', actorUserId: actor.userId, sessionId: actor.sessionId ?? null, requestId: actor.requestId ?? null, action, domain: 'WORKFORCE', resourceType, resourceId, scopeType: outletId ? 'OUTLET' : 'RESTAURANT', scopeId: outletId ?? actor.restaurantId, status: 'SUCCESS', beforeState, afterState, metadata: { resourceId } }, { transaction });
  }

  async function checkTenant(actor: WorkforceActor, transaction?: Transaction): Promise<void> {
    const workspace = await WorkspaceModel.findOne({ where: { id: actor.workspaceId, organizationId: actor.organizationId }, transaction });
    const restaurant = await RestaurantModel.findOne({ where: { id: actor.restaurantId, workspaceId: actor.workspaceId }, transaction });
    if (!workspace || !restaurant) workforceError('Restaurant scope is not available.', 404);
  }

  async function checkOutlet(actor: WorkforceActor, outletId: string, transaction?: Transaction) {
    await checkTenant(actor, transaction);
    const outlet = await OutletModel.findOne({ where: { id: outletId, restaurantId: actor.restaurantId, status: 'ACTIVE' }, transaction });
    if (!outlet) workforceError('Outlet not found.', 404);
    return outlet;
  }

  async function staff(actor: WorkforceActor, staffId: string, transaction?: Transaction) {
    const record = await models.staff.findOne({ where: { id: staffId, restaurantId: actor.restaurantId, organizationId: actor.organizationId, workspaceId: actor.workspaceId }, transaction });
    if (!record) workforceError('Staff member not found.', 404);
    return record;
  }

  async function catalog(actor: WorkforceActor, table: 'departments' | 'jobTitles', id: string, transaction?: Transaction): Promise<void> {
    const item = await models[table].findOne({ where: { id, restaurantId: actor.restaurantId, status: 'ACTIVE' }, transaction });
    if (!item) workforceError('Staff catalog entry not found.', 404);
  }

  async function create(actor: WorkforceActor, input: Values) {
    return sequelize.transaction(async (transaction) => {
      await checkOutlet(actor, String(input['primaryOutletId']), transaction);
      const user = await UserModel.findOne({ where: { id: String(input['userId']), organizationId: actor.organizationId, status: 'ACTIVE' }, transaction });
      if (!user) workforceError('Active user in organization not found.', 404);
      if (input['departmentId']) await catalog(actor, 'departments', String(input['departmentId']), transaction);
      if (input['jobTitleId']) await catalog(actor, 'jobTitles', String(input['jobTitleId']), transaction);
      const allocated = await sequelize.query<{ current_number: number }>(`INSERT INTO workforce_employee_number_counters (restaurant_id, current_number) VALUES (:restaurantId, 1) ON CONFLICT (restaurant_id) DO UPDATE SET current_number = workforce_employee_number_counters.current_number + 1 RETURNING current_number`, { replacements: { restaurantId: actor.restaurantId }, type: QueryTypes.SELECT, transaction });
      const employeeNumber = `EMP-${String(allocated[0].current_number).padStart(6, '0')}`;
      const created = await models.staff.create({ ...input, organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId, employeeNumber, employmentStatus: 'ACTIVE' }, { transaction });
      await models.outlets.create({ staffProfileId: created.get('id'), restaurantId: actor.restaurantId, outletId: input['primaryOutletId'], isPrimary: true, startDate: input['joiningDate'], endDate: null, status: 'ACTIVE' }, { transaction });
      if (process.env.NODE_ENV === 'test' && process.env.WORKFORCE_RUNTIME === '1' && process.env.WORKFORCE_FORCE_FAILURE === 'staff-create') throw new AppError('DATABASE_ERROR', 'Forced Workforce rollback.', 503);
      await audit(actor, 'CREATE', 'STAFF_PROFILE', String(created.get('id')), transaction, undefined, { employeeNumber }, String(input['primaryOutletId']));
      return view(created);
    });
  }

  async function list(actor: WorkforceActor, filters: Values) {
    const page = Number(filters['page'] ?? 1);
    const pageSize = Number(filters['pageSize'] ?? 20);
    const where: Values = { organizationId: actor.organizationId, workspaceId: actor.workspaceId, restaurantId: actor.restaurantId };
    for (const name of ['employmentStatus', 'employmentType', 'departmentId', 'jobTitleId', 'employeeNumber', 'primaryOutletId']) if (filters[name]) where[name] = filters[name];
    if (filters['outletId']) where['id'] = { [Op.in]: (await models.outlets.findAll({ where: { restaurantId: actor.restaurantId, outletId: filters['outletId'], status: 'ACTIVE' }, attributes: ['staffProfileId'] })).map((row) => row.get('staffProfileId')) };
    if (filters['search']) {
      const search = `%${String(filters['search']).replace(/[\\%_]/g, '\\$&')}%`;
      where[Op.or as unknown as string] = [{ employeeNumber: { [Op.iLike]: search } }, { displayName: { [Op.iLike]: search } }, { firstName: { [Op.iLike]: search } }, { lastName: { [Op.iLike]: search } }, { email: { [Op.iLike]: search } }, { phone: { [Op.iLike]: search } }];
    }
    const result = await models.staff.findAndCountAll({ where, attributes: ['id', 'userId', 'restaurantId', 'primaryOutletId', 'employeeNumber', 'firstName', 'lastName', 'displayName', 'employmentType', 'employmentStatus', 'departmentId', 'jobTitleId', 'createdAt'], limit: pageSize, offset: (page - 1) * pageSize, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
    return { data: result.rows.map(view), pagination: { page, pageSize, total: result.count, totalPages: Math.ceil(result.count / pageSize) } };
  }

  async function update(actor: WorkforceActor, staffId: string, input: Values) {
    return sequelize.transaction(async (transaction) => {
      const current = await staff(actor, staffId, transaction);
      if (input['departmentId']) await catalog(actor, 'departments', String(input['departmentId']), transaction);
      if (input['jobTitleId']) await catalog(actor, 'jobTitles', String(input['jobTitleId']), transaction);
      const before = view(current);
      await current.update(input, { transaction });
      await audit(actor, 'UPDATE', 'STAFF_PROFILE', staffId, transaction, { employmentStatus: before['employmentStatus'], departmentId: before['departmentId'], jobTitleId: before['jobTitleId'] }, { employmentStatus: current.get('employmentStatus'), departmentId: current.get('departmentId'), jobTitleId: current.get('jobTitleId') });
      return view(current);
    });
  }

  async function changeStatus(actor: WorkforceActor, staffId: string, status: 'ACTIVE' | 'INACTIVE') {
    const current = await staff(actor, staffId);
    if (current.get('employmentStatus') === 'TERMINATED' && status === 'ACTIVE') workforceError('Terminated staff cannot be reactivated.', 409);
    return update(actor, staffId, { employmentStatus: status });
  }

  async function addOutlet(actor: WorkforceActor, staffId: string, input: Values) {
    return sequelize.transaction(async (transaction) => {
      const member = await staff(actor, staffId, transaction);
      if (member.get('employmentStatus') !== 'ACTIVE') workforceError('Staff must be active.', 409);
      await checkOutlet(actor, String(input['outletId']), transaction);
      if (input['endDate'] && String(input['endDate']) < String(input['startDate'])) workforceError('End date precedes start date.');
      if (input['isPrimary']) {
        const primary = await models.outlets.findOne({ where: { staffProfileId: staffId, status: 'ACTIVE', isPrimary: true }, transaction });
        if (primary) workforceError('Staff already has a primary outlet.', 409);
      }
      const created = await models.outlets.create({ staffProfileId: staffId, restaurantId: actor.restaurantId, outletId: input['outletId'], isPrimary: input['isPrimary'] ?? false, startDate: input['startDate'], endDate: input['endDate'] ?? null, status: 'ACTIVE' }, { transaction });
      if (input['isPrimary']) await member.update({ primaryOutletId: input['outletId'] }, { transaction });
      await audit(actor, 'CREATE', 'STAFF_OUTLET_ASSIGNMENT', String(created.get('id')), transaction, undefined, { outletId: input['outletId'] }, String(input['outletId']));
      return view(created);
    });
  }

  async function outletAssignments(actor: WorkforceActor, staffId: string) {
    await staff(actor, staffId);
    return (await models.outlets.findAll({ where: { staffProfileId: staffId, restaurantId: actor.restaurantId }, order: [['createdAt', 'DESC']] })).map(view);
  }

  return { audit, checkTenant, checkOutlet, staff, catalog, create, list, update, changeStatus, addOutlet, outletAssignments };
}