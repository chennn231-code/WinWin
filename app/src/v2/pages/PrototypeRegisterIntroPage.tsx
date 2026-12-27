import { Link } from 'react-router-dom';
import { REGISTRATION_BOUNDARY_LABELS } from '../data/registrationCopy';

export function PrototypeRegisterIntroPage() {
  return (
    <section className="v2-page v2-register-page">
      <header className="v2-page-heading">
        <p className="eyebrow">Prototype 註冊流程</p>
        <h1>先選擇你的身分</h1>
        <p>讓協作者知道你是誰。選完後仍需完成相應驗證，並收到邀請、同意加入，才看得到個案資料。</p>
      </header>
      <div className="v2-registration-steps" aria-label="四層權限說明">
        {REGISTRATION_BOUNDARY_LABELS.map((item) => <div key={item.title}><strong>{item.title}</strong><span>{item.description}</span></div>)}
      </div>
      <p className="v2-logic-note">完成註冊不代表可以查看所有個案；每個個案都有各自的參與範圍與期限。</p>
      <div className="v2-form-actions"><Link className="primary-button" to="/v2/prototype/register/identity">開始選擇主要身分</Link><Link className="text-button" to="/v2/prototype">返回體驗入口</Link></div>
    </section>
  );
}
