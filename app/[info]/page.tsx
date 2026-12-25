import { notFound } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/common";
const pages = {
  suporte: [
    "Suporte",
    "Onde encontro o PDF da fatura?",
    "Baixe a segunda via digital pelo aplicativo ou site da distribuidora. Use o PDF original de até 8 páginas e 8 MB, com texto selecionável e sem senha. Se tiver apenas uma foto, escolha Preencher manualmente.",
    "Por que não há uma estimativa?",
    "Use a geração das placas entre as duas datas de leitura da fatura. Para estimar a economia em reais, também precisamos da energia enviada à rede e das tarifas aplicáveis à sua instalação.",
    "Não consigo entrar",
    "Na tela de entrada, toque em Esqueci minha senha. Abra o link mais recente no mesmo navegador. Se necessário, confira a pasta de spam.",
    "Como instalo o Conta Clara no celular?",
    "No menu do navegador ou em Compartilhar, escolha Adicionar à Tela de Início ou Instalar aplicativo.",
  ],
  privacidade: [
    "Privacidade",
    "Dados da conta",
    "O Supabase autentica seu e-mail e sua senha. Cookies mantêm sua sessão e permitem confirmar o e-mail no mesmo navegador. Use Sair ao terminar em um aparelho compartilhado.",
    "Dados da fatura",
    "O Conta Clara lê o PDF no seu aparelho. O servidor recebe os dados de consumo e cobrança, datas, município quando identificado e um código derivado da instalação e do usuário. Não enviamos o PDF, nome, CPF ou endereço da fatura. O histórico autorizado fica no Supabase.",
    "Seu controle",
    "Se você não escolher salvar, o resumo fica disponível apenas durante a análise. Para excluir resumos salvos, abra Contas anteriores. Ao compartilhar, você escolhe o destino. A leitura em voz alta utiliza o recurso de voz do aparelho.",
  ],
  termos: [
    "Termos de uso",
    "Finalidade",
    "O Conta Clara ajuda a interpretar contas de distribuidoras brasileiras. Use documentos próprios ou autorizados. A estimativa completa atende à modalidade residencial B1 convencional em um imóvel sem bateria ou rateio.",
    "Como interpretar o resultado",
    "As estimativas dependem da precisão da fatura e da geração informada. Confira sempre o documento original. O Conta Clara não monitora seus equipamentos. Para contestar uma cobrança, fale com a distribuidora.",
    "Acesso pessoal",
    "Use somente sua conta e documentos que você tem autorização para consultar.",
  ],
};
export function generateStaticParams() {
  return Object.keys(pages).map((info) => ({ info }));
}
export default async function Info({
  params,
}: {
  params: Promise<{ info: string }>;
}) {
  const { info } = await params;
  if (!Object.hasOwn(pages, info)) notFound();
  const [title, ...rest] = pages[info as keyof typeof pages];
  return (
    <main className="workspace stack" style={{ paddingBlock: 36 }}>
      <Brand />
      <article className="card stack">
        <h1>{title}</h1>
        {rest.map((s, i) =>
          i % 2 ? <p key={s}>{s}</p> : <h2 key={s}>{s}</h2>,
        )}
        <Link className="btn" href="/app">
          Meu acesso
        </Link>
        <Link className="link" href="/">
          Voltar ao início
        </Link>
      </article>
    </main>
  );
}
