import { beforeEach, describe, expect, it, vi } from 'vitest';
const stubs = vi.hoisted(() => ({
  rpc: vi.fn(), upload: vi.fn(), remove: vi.fn(), update: vi.fn(),
  requireAdmin: vi.fn(), getOptionalUser: vi.fn(),
  admin: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  tryCreateAdminClient: stubs.admin,
  getOptionalUser: stubs.getOptionalUser,
  requireAdmin: stubs.requireAdmin,
  requireAuthenticatedUser: vi.fn(),
  recordAuditLog: vi.fn(),
}));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: vi.fn() }));
import { POST as checkout } from '@/app/api/orders/route';
import { POST as upload } from '@/app/api/upload/route';
import { POST as newsletter } from '@/app/api/newsletter/route';
const orderId = 'd004b355-bb70-4e8b-b1d9-6c3df1258765';
const payload = { items:[{ id:'p1',quantity:1 }], shipping:{name:'Test Person',phone:'+91 9000000000',address:'Test Road',city:'Test City',pincode:'360001'},dpdp_consent:true };
let ip = 10;
function request(path: string, body: BodyInit, json = false) {
  return new Request('https://shop.example' + path,{method:'POST',headers:{host:'shop.example','x-vercel-forwarded-for': '192.0.2.'+(ip++),...(json ? {'content-type':'application/json'} : {})},body});
}
const proof = () => new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])],'proof.png',{type:'image/png'});
const form = () => { const f = new FormData(); f.set('order',JSON.stringify(payload)); f.set('proof',proof()); return f; };
beforeEach(() => {
  vi.clearAllMocks();
  stubs.rpc.mockResolvedValue({data:[{order_id:orderId,order_number:'ORDER',total_amount:100}],error:null});
  stubs.upload.mockResolvedValue({error:null});
  stubs.remove.mockResolvedValue({error:null});
  stubs.update.mockReturnValue({eq:()=>({eq:()=>({select:()=>({maybeSingle:async()=>({data:{id:orderId},error:null})})})})});
  stubs.getOptionalUser.mockResolvedValue({user:null});
  stubs.requireAdmin.mockResolvedValue({ok:false,error:'Unauthorized',status:401});
  stubs.admin.mockReturnValue({rpc:stubs.rpc,storage:{from:()=>({upload:stubs.upload,remove:stubs.remove})},from:()=>({update:stubs.update,upsert:async()=>({error:null})})});
});
describe('server checkout boundary', () => {
  it('rejects a caller-supplied proof path before creating an order', async () => {
    const res = await checkout(request('/api/orders',JSON.stringify({...payload,payment_proof_url:'proofs/abcdef.png'}),true));
    expect(res.status).toBe(400); expect(stubs.rpc).not.toHaveBeenCalled(); expect(stubs.upload).not.toHaveBeenCalled();
  });
  it('uploads only after order succeeds, under that order ID', async () => {
    const res=await checkout(request('/api/orders',form()));
    expect(res.status).toBe(201);
    expect(stubs.rpc).toHaveBeenCalledWith('create_secure_order',expect.objectContaining({p_payment_proof_url:null}));
    expect(stubs.rpc.mock.invocationCallOrder[0]).toBeLessThan(stubs.upload.mock.invocationCallOrder[0]);
    expect(stubs.upload).toHaveBeenCalledWith('proofs/'+orderId+'.png',expect.any(Buffer),expect.objectContaining({upsert:false}));
    expect((await res.json()).order.payment_status).toBe('Pending Review');
  });
  it('does not store a screenshot when order validation fails', async () => {
    stubs.rpc.mockResolvedValue({data:null,error:{message:'Product not available'}});
    const res=await checkout(request('/api/orders',form()));
    expect(res.status).toBe(400); expect(stubs.upload).not.toHaveBeenCalled();
  });
  it('keeps the already created order if storage fails', async () => {
    stubs.upload.mockResolvedValue({error:{message:'Storage unavailable'}});
    const res=await checkout(request('/api/orders',form())); const data=await res.json();
    expect(res.status).toBe(201); expect(data.order.payment_status).toBe('Unpaid'); expect(data.warning).toBeTruthy(); expect(stubs.rpc).toHaveBeenCalledTimes(1);
  });
  it('blocks standalone proof uploads and missing consent', async () => {
    const f=new FormData(); f.set('purpose','payment-proof'); f.set('file',proof());
    expect((await upload(request('/api/upload',f))).status).toBe(400);
    expect((await checkout(request('/api/orders',JSON.stringify({...payload,dpdp_consent:false}),true))).status).toBe(400);
    expect((await newsletter(request('/api/newsletter',JSON.stringify({email:'t@example.com'}),true))).status).toBe(400);
  });
});
