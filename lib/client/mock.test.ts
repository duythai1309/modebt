import { expect, it } from 'vitest';
import { mock } from './mock';
it('ghi nợ rồi nhận tiền tăng số dư 30.000đ', async () => {
 const c = (await mock.listCustomers({q:'lan'}))[0];
 await mock.createEntry({customerId:c.id,kind:'credit',amount:50000,items:[],source:'manual'});
 await mock.createEntry({customerId:c.id,kind:'payment',amount:20000,items:[],source:'manual'});
 expect((await mock.getCustomer(c.id)).customer.balance).toBe(c.balance+30000);
});
it('tìm không dấu',async()=>expect((await mock.listCustomers({q:'chi lan'}))[0].name).toBe('Chị Lan'));
