import { Customer, CustomerAddress } from '../domain/entities';
import { CustomerAddressModel, CustomerModel } from './models';

export const mapCustomer = (model: CustomerModel): Customer => model.get({ plain: true }) as Customer;
export const mapCustomerAddress = (model: CustomerAddressModel): CustomerAddress => model.get({ plain: true }) as CustomerAddress;
