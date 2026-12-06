const rota='/api/somashield';
const fila=rota+'/enrollment';
const naoInformado='Não informado';
const tipos={ethernet:'Ethernet',wifi:'Wi-Fi',nao_informado:'Tipo não informado'};
const politicas={nao_definido:'Não definido',sim:'Sim',nao:'Não'};
const marcasGrupo=['Farm','Animale','NV','Carol Bassi','Foxton','Maria Filó','Off Premium','Fábula','Cris Barros'];
const tiposComputador=['Servidor','Caixa01','Caixa02','Caixa03','Estoque','Administrativo','Gerencia'];
const statusWifi={
 nao_definido:'Wi-Fi pendente de validação',
 sim:'Wi-Fi autorizado',
 nao:'Wi-Fi não autorizado pela política cadastrada',
};
const LIMITE_ATUALIZACAO=15*60000;
const CABECALHOS_EVENTOS=['Data','Nível','Categoria','Código','Resumo','Referência','Alvo'];
const camposEvento=evento=>[
 dataHora.format(new Date(evento.data)),evento.nivel,evento.categoria,evento.codigo,evento.resumo,evento.referencia,evento.alvo,
];

export function textoRelatorioAtividade(relatorio) {
 const {nomeComputador,versao,status,verificadoEm,logAtividade,tarefas}=relatorio;
 const linhas=[
  'Resumo limitado de atividade do SomaShield',
  'Computador: '+nomeComputador,
  'Versão: '+versao,
  'Status: '+status,
  'Verificação (UTC): '+verificadoEm,
  'Relatório gerado (UTC): '+logAtividade.geradoEm,
  'Relatório truncado: '+(logAtividade.truncado?'Sim':'Não'),
 ];
 if (!logAtividade.eventos.length) linhas.push('','Nenhum evento neste relatório.');
 for (const evento of logAtividade.eventos) {
  const valores=[evento.data,evento.nivel,evento.categoria,evento.codigo,evento.resumo,evento.referencia,evento.alvo];
  linhas.push('',...CABECALHOS_EVENTOS.map((rotulo,i)=>rotulo+': '+(valores[i]||'—')));
 }
 return linhas.join('\n')+'\n';
}

export function linhasSomaShield(computadores,{filtro,termo,agora}) {
 const prioridade=status=>status==='Atenção'?0:status==='Normal'?1:2;
 const ordenados=[...computadores].sort((a,b)=>prioridade(a.status)-prioridade(b.status)||
  (a.nomeLoja??'Não informado').localeCompare(b.nomeLoja??'Não informado','pt-BR')||
  (a.nomeComputador??'').localeCompare(b.nomeComputador??'','pt-BR'));
 return ordenados.flatMap(pc=>{
  const ambas=pc.conexoes.some(item=>item.tipo==='ethernet')&&pc.conexoes.some(item=>item.tipo==='wifi');
  if (filtro==='ambas'&&!ambas) return [];
  const conexoes=pc.conexoes.length?pc.conexoes:[{tipo:null,ip:null}];
  const aguardando=pc.ultimaComunicacao===null;
  const desatualizado=!aguardando&&agora-pc.ultimaComunicacao>=LIMITE_ATUALIZACAO;
  return conexoes.filter(item=>!filtro||filtro==='ambas'||item.tipo===filtro).flatMap(item=>{
   const campos=[pc.nomeLoja??naoInformado,pc.marca??naoInformado,item.ip??'—',pc.nomeComputador,pc.computador??naoInformado,tipos[item.tipo]??'—'];
   if (!campos.some(valor=>valor.toLocaleLowerCase('pt-BR').includes(termo))) return [];
   return [{pc,campos,tipo:item.tipo,desatualizado,aguardando,semConexao:item.tipo===null&&!aguardando,
    wifi:item.tipo==='wifi'?statusWifi[pc.wifiAutorizado]:null}];
  });
 });
}

const dataHora=new Intl.DateTimeFormat('pt-BR',{
 timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'medium',
});

function elemento(tag,texto,classe) {
 const el=document.createElement(tag);
 if (texto!==undefined) el.textContent=texto;
 if (classe) el.className=classe;
 return el;
}

function botao(texto,acao) {
 const el=elemento('button',texto,'quiet');
 el.type='button';
 el.onclick=acao;
 return el;
}

function mensagem() {
 const el=elemento('p',undefined,'status-message');
 el.setAttribute('role','status');
 return el;
}

function montarRolagemAtividade(bloco,moldura,tabela,dialog) {
 const regiao=elemento('div',undefined,'somashield-eventos');
 const barra=elemento('input',undefined,'somashield-rolagem');
 barra.type='range';
 barra.min='0';
 barra.value='0';
 barra.step='1';
 barra.hidden=true;
 barra.setAttribute('aria-label','Rolagem horizontal da tabela de atividade');

 function sincronizar() {
  const limite=Math.max(0,moldura.scrollWidth-moldura.clientWidth);
  barra.max=String(limite);
  barra.value=String(moldura.scrollLeft);
  barra.hidden=limite===0;
 }

 barra.addEventListener('input',()=>{moldura.scrollLeft=Number(barra.value);});
 moldura.addEventListener('scroll',sincronizar,{passive:true});
 const dimensoes=new ResizeObserver(()=>{
  if (regiao.isConnected) sincronizar();
  else dimensoes.disconnect();
 });
 dimensoes.observe(moldura);
 dimensoes.observe(tabela);
 dialog.addEventListener('close',()=>dimensoes.disconnect(),{once:true});
 regiao.append(barra,moldura);
 bloco.append(regiao);
 sincronizar();
}

export function iniciarSomaShield(conteudo,{api,podeEditar,modal,intervalo}) {
 const quadro=elemento('section',undefined,'surface stores-panel');
 const busca=elemento('input');
 busca.type='search';
 busca.placeholder='Buscar computadores';
 busca.setAttribute('aria-label','Buscar por loja, marca, IP, computador ou tipo de conexão');
 const atualizar=botao('Atualizar',()=>carregar());
 const administrar=botao('Gerenciar credenciais',()=>abrirCredenciais());
 const solicitacoes=botao('Solicitações de instalação',()=>abrirPendencias());
 const log=botao('Log',()=>abrirLog());
 const semComunicacao=botao('Log Máquinas sem comunicação',()=>abrirSemComunicacao());
 const acoesMaster=[administrar,solicitacoes,log,semComunicacao];
 for (const acao of acoesMaster) acao.hidden=true;
 const ferramentas=elemento('div',undefined,'table-toolbar');
 const campoBusca=elemento('div',undefined,'search');
 campoBusca.append(busca);
 const filtro=elemento('select');
 filtro.setAttribute('aria-label','Tipo de conexão');
 for (const [valor,nome] of [['','Todas as conexões'],['ethernet',tipos.ethernet],['wifi',tipos.wifi],
  ['ambas','Ambas as conexões'],['nao_informado',tipos.nao_informado]]) {
  const opcao=elemento('option',nome);
  opcao.value=valor;
  filtro.append(opcao);
 }
 ferramentas.append(campoBusca,filtro,atualizar,...acoesMaster);
 const estado=mensagem();
 const moldura=elemento('div',undefined,'table-scroll');
 const tabela=elemento('table');
 const cabecalho=tabela.createTHead().insertRow();
 for (const titulo of ['Nome da loja','Marca','IP','Nome do computador','Computador','Tipo de conexão','Status','Versão','Log de Atividade']) {
  const th=elemento('th',titulo);
  th.scope='col';
  cabecalho.append(th);
 }
 const corpo=tabela.createTBody();
 moldura.append(tabela);
 quadro.append(ferramentas,estado,moldura);
 conteudo.replaceChildren(quadro);
 let computadores=null, consulta, disponivel=false, primeiraConsulta=true;
 let consultadoEm=0, inicioLocal=0, temporizadorSinalizacao;

 function mostrar() {
  clearTimeout(temporizadorSinalizacao);
  corpo.replaceChildren();
  for (const acao of acoesMaster) acao.hidden=!disponivel||!podeEditar();
  if (!computadores) return;
  const termo=busca.value.trim().toLocaleLowerCase('pt-BR');
  const agora=consultadoEm+performance.now()-inicioLocal;
  const encontrados=linhasSomaShield(computadores,{filtro:filtro.value,termo,agora});
  let proxima=Infinity;
  for (const {pc,aguardando,desatualizado} of encontrados) {
   if (!aguardando&&!desatualizado) proxima=Math.min(proxima,pc.ultimaComunicacao+LIMITE_ATUALIZACAO-agora);
  }
  if (Number.isFinite(proxima)) temporizadorSinalizacao=setTimeout(mostrar,Math.max(1,Math.ceil(proxima)));
  for (const {pc,campos,tipo,desatualizado,aguardando,semConexao,wifi} of encontrados) {
   const linha=corpo.insertRow();
   for (const valor of campos) linha.insertCell().textContent=valor;
   const computador=linha.cells[3];
   if (!aguardando) computador.append(elemento('p','Última comunicação: '+dataHora.format(pc.ultimaComunicacao),'subtext'));
   else computador.append(elemento('p','Aguardando primeira leitura','subtext'));
   if (desatualizado) computador.append(elemento('strong','Atualização desatualizada','subtext'));
   if (disponivel&&podeEditar()) computador.append(botao('Editar computador',()=>editar(pc)));
   if (wifi) linha.cells[4].append(elemento('p',wifi,'subtext'));
   if (semConexao) linha.cells[4].append(elemento('p','Nenhuma conexão Ethernet/Wi-Fi IPv4 informada nesta leitura','subtext'));
   const {status,versao}=pc;
   const statusCelula=linha.insertCell();
   statusCelula.append(elemento('strong',status??'Não informado',
    status==='Normal'?'somashield-normal':status==='Atenção'?'somashield-atencao':undefined));
   linha.insertCell().textContent=versao??'Não informada';
   const atividade=linha.insertCell();
   const acoes=elemento('div',undefined,'somashield-machine-actions');
   if (versao&&disponivel&&podeEditar()) acoes.append(botao('Ver log',()=>abrirAtividade(pc)));
   const wifiAtivo=pc.conexoes?.some(item=>item.tipo==='wifi');
   const linhaAcao=tipo==='wifi'||!wifiAtivo;
   if (pc.ocultarElegivel&&linhaAcao&&disponivel&&podeEditar()) acoes.append(botao('Excluir máquina',()=>ocultarMaquina(pc)));
   if (acoes.childElementCount) atividade.append(acoes);
   else atividade.textContent='—';
  }
  if (!encontrados.length) {
   const celula=corpo.insertRow().insertCell();
   celula.colSpan=9;
   celula.textContent=computadores.length?'Nenhum computador encontrado para a busca':'Nenhum computador registrado';
  }
 }

 async function ocultarMaquina(pc) {
  if (!window.confirm('Remover '+pc.nomeComputador+' da tabela? O cadastro, a credencial e o histórico serão preservados. Se um relatório válido voltar a informar Wi-Fi, a máquina reaparecerá.')) return;
  try {
   await api(rota+'/excluir',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:pc.id})});
   computadores=computadores.filter(item=>item.id!==pc.id);
   mostrar();
  } catch (erro) {
   estado.textContent=erro.message;
  }
 }

 function carregar() {
  consulta??=consultar().finally(()=>{consulta=undefined;});
  return consulta;
 }

 async function coletarPaginas(caminho,chave) {
  const itens=[];
  let dados, cursor;
  do {
   dados=await api(caminho+(cursor?'?depois='+encodeURIComponent(cursor):''));
   itens.push(...dados[chave]);
   cursor=dados.depois;
  } while (cursor);
  itens.sort((a,b)=>(a.nomeComputador??'').localeCompare(b.nomeComputador??'','pt-BR'));
  return {...dados,[chave]:itens};
 }

 async function consultar() {
  atualizar.disabled=true;
  try {
   const dados=await coletarPaginas(rota,'computadores');
   computadores=dados.computadores.filter(pc=>pc.desinstaladaEm===null);
   consultadoEm=dados.consultadoEm;
   inicioLocal=performance.now();
   disponivel=true;
   estado.textContent='';
   if (primeiraConsulta&&podeEditar()) {
    primeiraConsulta=false;
    void abrirPendencias(true);
   }
  } catch {
   disponivel=false;
   estado.textContent='Não foi possível consultar o SomaShield.';
  } finally {
   atualizar.disabled=false;
   mostrar();
  }
 }

 function editar(pc) {
  const painel=modal('Editar computador');
  const form=elemento('form',undefined,'forecast-form');
  function campo(rotulo,valor) {
   const label=elemento('label',rotulo);
   const input=elemento('input');
   input.maxLength=120;
   input.placeholder=naoInformado;
   input.value=valor??'';
   label.append(input);
   form.append(label);
   return input;
  }
  const loja=campo('Nome da loja',pc.nomeLoja);
  function selecao(rotulo,valor,opcoes) {
   const label=elemento('label',rotulo);
   const input=elemento('select');
   for (const [chave,nome] of opcoes) {
    const opcao=elemento('option',nome);
    opcao.value=chave;
    input.append(opcao);
   }
   input.value=valor??'';
   label.append(input);
   form.append(label);
   return input;
  }
  const marca=selecao('Marca',pc.marca,[['','Não informado'],...marcasGrupo.map(nome=>[nome,nome])]);
  const computador=selecao('Computador',pc.computador,[['','Não informado'],...tiposComputador.map(nome=>[nome,nome])]);
  const wifiLabel=elemento('label','Wi-Fi autorizado');
  const wifi=elemento('select');
  for (const [valor,nome] of Object.entries(politicas)) {
   const opcao=elemento('option',nome);
   opcao.value=valor;
   wifi.append(opcao);
  }
  wifi.value=pc.wifiAutorizado;
  wifiLabel.append(wifi);
  form.append(wifiLabel);
  const salvar=elemento('button','Salvar','primary-action');
  salvar.type='submit';
  const feedback=mensagem();
  form.append(salvar,feedback);
  painel.append(form);
  form.onsubmit=async evento=>{
   evento.preventDefault();
   salvar.disabled=true;
   try {
    await api(rota+'/editar',{id:pc.id,nomeLoja:loja.value,marca:marca.value,computador:computador.value,wifiAutorizado:wifi.value});
    painel.closest('dialog').close();
    if (consulta) await consulta;
    await carregar();
   } catch (erro) {
    feedback.textContent=erro.message;
    salvar.disabled=false;
   }
  };
 }

 async function abrirCredenciais() {
  const painel=modal('Credenciais do SomaShield');
  const secao=elemento('div');
  const feedback=mensagem();
  const resultado=elemento('div');
  painel.append(secao,feedback,resultado);
  painel.closest('dialog').addEventListener('close',()=>resultado.replaceChildren(),{once:true});
  const caminho=rota+'/credenciais';
  const provisionar=botao('Provisionar instalação',()=>executar('provisionar'));
  secao.append(provisionar);
  const lista=elemento('ul');
  secao.append(lista);

  async function atualizarLista() {
   const {instalacoes}=await coletarPaginas(caminho,'instalacoes');
   lista.replaceChildren();
   for (const item of instalacoes) {
    const linha=elemento('li',item.nomeComputador
     ? item.nomeComputador+' · '+item.id : 'Aguardando primeiro registro · '+item.id);
    linha.append(elemento('p',item.ativa?'Credencial ativa':'Credencial revogada','subtext'));
    if (!item.desinstaladaEm) linha.append(botao('Substituir credencial',()=>executar('substituir',item.id)));
    if (item.ativa) linha.append(botao('Revogar credencial',()=>executar('revogar',item.id)));
    lista.append(linha);
   }
  }

  async function executar(acao,id) {
   if (id&&!window.confirm(acao==='revogar'?'Revogar a credencial desta instalação?':'Substituir e invalidar a credencial anterior?')) return;
   secao.inert=true;
   resultado.replaceChildren();
   feedback.textContent='';
   try {
    const dados=await api(caminho,id?{acao,id}:{acao});
    if (!painel.contains(resultado)||!painel.closest('dialog').open) return;
    if (dados.credencial) {
     const label=elemento('label','Credencial exibida uma vez. Guarde-a no canal protegido do TI.');
     const entrada=elemento('input');
     entrada.readOnly=true;
     entrada.value=dados.credencial;
     entrada.autocomplete='off';
     entrada.spellcheck=false;
     label.append(entrada);
     resultado.append(elemento('p','Instalação '+dados.id),label);
    } else {
     feedback.textContent='Credencial revogada.';
    }
    await atualizarLista();
   } catch (erro) {
    feedback.textContent=erro.message;
   } finally {
    secao.inert=false;
   }
  }

  try { await atualizarLista(); }
  catch (erro) { feedback.textContent=erro.message; }
 }

 async function abrirAtividade(pc) {
  const painel=modal('Log de Atividade');
  const bloco=elemento('div');
  const feedback=mensagem();
  painel.append(bloco,feedback);
  feedback.textContent='Carregando relatório…';
  try {
   const relatorio=await api(rota+'/atividade?instalacaoId='+encodeURIComponent(pc.id));
   if (!painel.contains(bloco)||!painel.closest('dialog').open) return;
   const {nomeComputador,versao,status,verificadoEm,logAtividade,tarefas}=relatorio;
   bloco.append(elemento('h3',nomeComputador),
    elemento('p','Versão '+versao+' · '+status),
    elemento('p','Última verificação: '+dataHora.format(new Date(verificadoEm))),
    elemento('p','Relatório gerado em '+dataHora.format(new Date(logAtividade.geradoEm))),
    elemento('p','Resumo limitado de atividade do SomaShield.','subtext'));
   if (logAtividade.truncado) bloco.append(elemento('strong','Relatório truncado. Alguns eventos ficaram fora do resumo.'));
   const texto=textoRelatorioAtividade(relatorio);
   bloco.append(botao('Copiar relatório',async()=>{
    try {
     await navigator.clipboard.writeText(texto);
     feedback.textContent='Relatório copiado.';
    } catch {
     const manual=elemento('textarea');
     manual.value=texto;
     manual.readOnly=true;
     manual.setAttribute('aria-label','Relatório para cópia manual');
     feedback.replaceChildren('Selecione e copie o relatório.',manual);
     manual.select();
    }
   }),botao('Baixar TXT',()=>{
    const url=URL.createObjectURL(new Blob([texto],{type:'text/plain;charset=utf-8'}));
    const link=elemento('a');
    link.href=url;
    link.download='somashield-atividade.txt';
    bloco.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
   }));
   const moldura=elemento('div',undefined,'table-scroll');
   const tabela=elemento('table');
   const cabecalho=tabela.createTHead().insertRow();
   const colunas=tarefas?.length?[...CABECALHOS_EVENTOS,'Ação']:CABECALHOS_EVENTOS;
   for (const nome of colunas) {
    const th=elemento('th',nome);
    th.scope='col';
    cabecalho.append(th);
   }
   const corpo=tabela.createTBody();
   for (const evento of logAtividade.eventos) {
    const linha=corpo.insertRow();
    for (const valor of camposEvento(evento)) linha.insertCell().textContent=valor||'—';
    if (tarefas?.length) {
     const alvo=tarefas.find(t=>evento.codigo==='tarefa-acionavel'&&t.referencia===evento.referencia);
     const celula=linha.insertCell();
     if(alvo) montarAcaoTarefa(celula,pc,nomeComputador,alvo);
    }
   }
   if (!logAtividade.eventos.length) {
    const vazio=corpo.insertRow().insertCell();
    vazio.colSpan=CABECALHOS_EVENTOS.length;
    vazio.textContent='Nenhum evento neste relatório.';
   }
   moldura.append(tabela);
   montarRolagemAtividade(bloco,moldura,tabela,painel.closest('dialog'));
   const historico=tarefas?.filter(t=>!t.atual)??[];
   if(historico.length) {
    bloco.append(elemento('h3','Detecções anteriores'));
    for(const tarefa of historico) {
     const item=elemento('div',undefined,'dialog-case');
     item.append(elemento('strong',tarefa.nome));
     montarAcaoTarefa(item,pc,nomeComputador,tarefa);
     bloco.append(item);
    }
   }
   feedback.textContent='';
  } catch (erro) {
   feedback.textContent=erro.message;
  }
 }

 function montarAcaoTarefa(celula,pc,computador,tarefa) {
  const estados={registrada:'Registrada',aguardando_aplicacao:'Aguardando aplicação',aplicada:'Aplicada',falhou:'Falhou'};
  const rotulos={permitir:'Permitir',bloquear:'Bloquear',excluir:'Excluir tarefa'};
  const feedback=elemento('p',estados[tarefa.estado]??'', 'subtext');
  if(tarefa.resultado) feedback.append(' · '+tarefa.resultado.replaceAll('_',' '));
  celula.append(feedback);
  let tentativa;
  for(const acao of tarefa.acoes) celula.append(botao(rotulos[acao],async()=>{
   if(acao==='excluir'&&!window.confirm('Excluir a tarefa '+tarefa.nome+' do computador '+computador+'?')) return;
   const body={acao,versaoDeteccao:tarefa.versaoDeteccao,...(acao==='excluir'?{confirmacao:{computador,nomeTarefa:tarefa.nome}}:{})};
   if(tentativa?.acao!==acao) tentativa={acao,chave:crypto.randomUUID()};
   const botoes=[...celula.querySelectorAll('button')];
   botoes.forEach(b=>{b.disabled=true;});
   try {
    await api(rota+'/task-control/v1/admin/installations/'+encodeURIComponent(pc.id)+
     '/detections/'+encodeURIComponent(tarefa.deteccaoId)+'/decisions',body,{'Idempotency-Key':tentativa.chave});
    await abrirAtividade(pc);
   } catch (erro) {
    feedback.textContent=erro.message;
    botoes.forEach(b=>{b.disabled=false;});
   }
  }));
 }

 async function abrirPendencias(automatica=false) {
  let dados;
  try { dados=await api(fila); }
  catch {
   if (!automatica) estado.textContent='Não foi possível consultar as solicitações.';
   return;
  }
  if (automatica&&(!dados.solicitacoes.length||document.querySelector('dialog[open]'))) return;
  const painel=modal('Solicitações de instalação');
  const bloco=elemento('div');
  painel.append(bloco);
  const caixa=painel.closest('dialog');
  let pendentes=dados.solicitacoes, indice=0, atualizando=false, falhou=false;
  const aberta=()=>caixa.open&&painel.contains(bloco);

  function renderizar() {
   if (!aberta()) return;
   bloco.replaceChildren();
   const item=pendentes[indice];
   if (!item) {
    bloco.append(elemento('p','Nenhuma solicitação pendente.'));
    return;
   }
   const descricao=elemento('p','Confira o nome declarado pelo instalador e o contexto da instalação antes de copiar o código.');
   const codigo=elemento('input');
   codigo.readOnly=true;
   codigo.hidden=true;
   codigo.setAttribute('aria-label','Código de validação');
   const feedback=mensagem();
   const copiar=botao('Copiar',async()=>{
    try {
     await navigator.clipboard.writeText(codigo.value);
     feedback.textContent='Código copiado.';
    } catch {
     codigo.select();
     feedback.textContent='Selecione e copie o código.';
    }
   });
   copiar.hidden=true;
   const revelar=botao('Mostrar código',async()=>{
    revelar.disabled=true;
    try {
     const dados=await api(fila+'/revelar',{solicitacaoId:item.solicitacaoId});
     if (!aberta()||!bloco.contains(revelar)) return;
     codigo.value=dados.codigoValidacao;
     codigo.hidden=false;
     copiar.hidden=false;
     revelar.remove();
    } catch (erro) {
     feedback.textContent=erro.message;
     revelar.disabled=false;
    }
   });
   const recusar=botao('Recusar',async()=>{
    recusar.disabled=true;
    try {
     await api(fila+'/recusar',{solicitacaoId:item.solicitacaoId});
     await atualizar();
    } catch (erro) {
     feedback.textContent=erro.message;
     recusar.disabled=false;
    }
   });
   bloco.append(descricao,elemento('h3',item.nomeComputador),
    elemento('p','Solicitada em '+dataHora.format(new Date(item.solicitadaEm))),
    elemento('p','Válida até '+dataHora.format(new Date(item.expiraEm))),
    revelar,codigo,copiar,recusar,feedback);
   if (pendentes.length>1) {
    const anterior=botao('Anterior',()=>{indice--;renderizar();});
    const proxima=botao('Próxima',()=>{indice++;renderizar();});
    anterior.disabled=indice===0;
    proxima.disabled=indice===pendentes.length-1;
    bloco.append(anterior,elemento('span',' '+(indice+1)+' de '+pendentes.length+' '),proxima);
   }
  }

  async function atualizar() {
   if (atualizando||!aberta()) return;
   atualizando=true;
   try {
    const atual=pendentes[indice]?.solicitacaoId;
    const {solicitacoes:novas}=await api(fila);
    if (!aberta()) return;
    if (!falhou&&JSON.stringify(novas)===JSON.stringify(pendentes)) return;
    falhou=false;
    const novoIndice=novas.findIndex(item=>item.solicitacaoId===atual);
    if (novas.length<pendentes.length) void carregar();
    pendentes=novas;
    indice=novoIndice>=0?novoIndice:Math.max(0,Math.min(indice,pendentes.length-1));
    renderizar();
   } catch {
    falhou=true;
    if (aberta()) bloco.replaceChildren(elemento('p','Não foi possível atualizar as solicitações.'));
   } finally { atualizando=false; }
  }
  renderizar();
  const timer=setInterval(()=>{
   if (aberta()) void atualizar();
   else clearInterval(timer);
  },10000);
  caixa.addEventListener('close',()=>{
   clearInterval(timer);
   bloco.replaceChildren();
   pendentes=[];
  },{once:true});
 }

 async function abrirLog() {
  const painel=modal('Log de instalações');
  const lista=elemento('ul'), feedback=mensagem();
  const carregarMais=botao('Ver registros anteriores',()=>pagina());
  carregarMais.hidden=true;
  painel.append(lista,feedback,carregarMais);
  const rotulos={instalada:'Instalada',desinstalada:'Desinstalada',existente:'Instalação anterior ao log · última leitura registrada',ocultar_lista_wifi:'Removida da tabela pelo Master',reaparecer_wifi:'Reapareceu · Wi-Fi informado'};
  let antes=null;
  async function pagina() {
   carregarMais.disabled=true;
   try {
    const dados=await api(fila+'/log'+(antes?'?antes='+antes:''));
    for (const item of dados.eventos) {
     lista.append(elemento('li',item.nomeComputador+' · '+rotulos[item.acao]+' · '+dataHora.format(item.instante)));
    }
    feedback.textContent=lista.childElementCount?'':'Nenhum registro de instalação ou desinstalação.';
    antes=dados.antes;
    carregarMais.hidden=antes===null;
   } catch { feedback.textContent='Não foi possível consultar o log.'; }
   finally { carregarMais.disabled=false; }
  }
  await pagina();
 }

 async function abrirSemComunicacao() {
  const painel=modal('Máquinas sem comunicação');
  const lista=elemento('ul'), feedback=mensagem();
  painel.append(elemento('p','Máquinas que passaram mais de três dias sem comunicação. Use Excluir máquina para remover o registro desta lista.'),lista,feedback);
  async function atualizar() {
   try {
    const {maquinas}=await coletarPaginas(fila+'/sem-comunicacao','maquinas');
    lista.replaceChildren();
    for (const item of maquinas) {
     const linha=elemento('li',item.nomeComputador+' · '+(item.nomeLoja??naoInformado)+' · '+(item.marca??naoInformado));
     const detalhe=item.ultimaComunicacao===null?'Nenhuma leitura recebida':'Última comunicação: '+dataHora.format(item.ultimaComunicacao);
     linha.append(elemento('p',detalhe+' · Incluída na lista em '+dataHora.format(item.detectadaEm)+
      (item.desinstaladaEm!==null?' · Desinstalada':''),'subtext'));
     const excluir=botao('Excluir máquina',async()=>{
      if (!window.confirm('Remover esta máquina da lista de máquinas sem comunicação?')) return;
      excluir.disabled=true;
      try {
       await api(fila+'/sem-comunicacao/excluir',{instalacaoId:item.instalacaoId});
       await atualizar();
      } catch (erro) {
       feedback.textContent=erro.message;
       excluir.disabled=false;
      }
     });
     linha.append(excluir);
     lista.append(linha);
    }
    feedback.textContent=maquinas.length?'':'Nenhuma máquina nesta lista.';
   } catch { feedback.textContent='Não foi possível consultar as máquinas sem comunicação.'; }
  }
  await atualizar();
 }

 busca.oninput=mostrar;
 filtro.onchange=mostrar;
 carregar();
 setInterval(carregar,intervalo);
}
