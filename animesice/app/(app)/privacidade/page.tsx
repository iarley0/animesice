export default function PrivacidadePage() {
  return (
    <article className="mx-auto max-w-shelf px-4 py-8" style={{ maxWidth: 720 }}>
          <h1 className="font-display text-display-xl text-snow">
            Política de Privacidade
          </h1>
          <p className="mt-1 text-caption text-mist">Última atualização: 2026</p>

          <div className="prose-body mt-6 space-y-4 text-body text-mist">
            <p>
              A AnimesIce respeita sua privacidade. Este documento descreve quais
              dados coletamos, as finalidades do tratamento, os terceiros
              envolvidos e como você pode exercer seus direitos previstos na
              LGPD (Lei nº 13.709/2018).
            </p>

            <h2 className="font-display text-display-lg text-snow">Dados coletados</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Conta e autenticação</strong>: nome, email e senha (hash)
                fornecidos no cadastro, usados para acesso e recuperação da conta.
              </li>
              <li>
                <strong>Sessão e segurança</strong>: cookies httpOnly com tokens
                de sessão (inacessíveis ao JavaScript), endereço IP e agente de
                navegador para prevenção de abuso, auditoria e encerramento de
                sessões.
              </li>
              <li>
                <strong>Uso da plataforma</strong>: histórico de reprodução,
                favoritos, avaliações, listas, comentários, coleção de cartas
                (gacha) e configurações de privacidade do perfil.
              </li>
              <li>
                <strong>Pagamentos e integrações opcionais</strong>: registros
                de pedidos VIP, cristais e doações processados pela LivePix, além
                do vínculo opcional com o Discord.
              </li>
              <li>
                <strong>Tokens de confirmação</strong>: códigos temporários
                enviados por email para validação de conta e troca de email ou
                senha.
              </li>
            </ul>

            <h2 className="font-display text-display-lg text-snow">
              Publicidade e terceiros
            </h2>
            <p>
              Para manter o serviço gratuito para não assinantes, exibimos
              anúncios por meio de parceiros externos (Adsterra e Google
              AdSense), além de proteção anti-bot (Cloudflare Turnstile) e envio
              de emails transacionais (Resend). Assinantes VIP não carregam
              scripts de publicidade. Não vendemos seus dados pessoais.
            </p>

            <h2 className="font-display text-display-lg text-snow">
              Retenção e segurança
            </h2>
            <p>
              Armazenamos os dados apenas pelo tempo necessário para cumprir as
              finalidades acima ou obrigações legais. Tokens de streaming e
              registros temporários expiram automaticamente; dados de sessão e
              auditoria seguem controles de acesso restritos e registros
              mínimos.
            </p>

            <h2 className="font-display text-display-lg text-snow">
              Seus direitos (LGPD)
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Confirmação do tratamento, acesso, correção ou anonimização/eliminação dos seus dados.</li>
              <li>Revogação de consentimento a qualquer momento.</li>
              <li>Portabilidade dos dados fornecidos por você e informação sobre compartilhamento.</li>
            </ul>
            <p>
              Para exercer qualquer direito, escreva para o email indicado na
              página de DMCA. Fornecemos confirmação simplificada de forma
              imediata sempre que possível e declaração completa em até 15 dias,
              nos termos do art. 19 da LGPD.
            </p>
          </div>
    </article>
  );
}
