import QRCode from 'qrcode';
import type {Statement} from '@/lib/contracts';
import {formatVnd} from '@/lib/core/format';
import {BANKS} from '@/lib/client/banks';
export async function QrBlock({qr,amount}:{qr:NonNullable<Statement['vietqr']>;amount:number}){const src=await QRCode.toDataURL(qr.payload,{width:320,margin:3,errorCorrectionLevel:'M'});return <section className="card"><h2>Chuyển khoản cho tiệm</h2>{/* eslint-disable-next-line @next/next/no-img-element */}<img className="qr" src={src} alt="Mã VietQR thanh toán" width={240} height={240}/><div className="stack"><strong>{BANKS.find(b=>b.bin===qr.bankBin)?.short??qr.bankBin}</strong><div>Số tài khoản: <strong>{qr.bankAccount}</strong></div><div>{qr.bankAccountName}</div><div>Số tiền: <strong>{formatVnd(amount)}</strong></div><p className="muted">Kiểm tra tên người nhận và nội dung chuyển khoản trong ứng dụng ngân hàng trước khi trả.</p></div></section>;}
