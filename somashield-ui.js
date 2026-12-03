const rota='/api/somashield';
const naoInformado='Não informado';
const tipos={ethernet:'Ethernet',wifi:'Wi-Fi',nao_informado:'Tipo não informado'};
const politicas={nao_definido:'Não definido',sim:'Sim',nao:'Não'};
const statusWifi={
 nao_definido:'Wi-Fi pendente de validação',
 sim:'Wi-Fi autorizado',
 nao:'Wi-Fi não autorizado pela política cadastrada',
};
const LIMITE_ATUALIZACAO=15*60000;

export function linhasSomaShield(computadores,{filtro,termo,agora,disponivel}) {
 return computadores.flatMap(pc=>{
  const ambas=pc.conexoes.some(item=>item.tipo==='ethernet')&&pc.conexoes.some(item=>item.tipo==='wifi');
  if (filtro==='ambas'&&!ambas) return [];
  const conexoes=pc.conexoes.length?pc.conexoes:[{tipo:null,ip:null}];
  const desatualizado=!disponivel||agora-pc.ultimaComunicacao>=LIMITE_ATUALIZACAO;
  return conexoes.filter(item=>!filtro||filtro==='ambas'||item.tipo===filtro).flatMap(item=>{
   const campos=[pc.nomeLoja??naoInformado,pc.marca??naoInformado,item.ip??'—',pc.nomeComputador,tipos[item.tipo]??'—'];
   if (!campos.some(valor=>valor.toLocaleLowerCase('pt-BR').includes(termo))) return [];
   return [{pc,campos,desatualizado,semConexao:item.tipo===null,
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

export function iniciarSomaShield(conteudo,{api,podeEditar,modal,intervalo}) {
 const quadro=elemento('section',undefined,'surface stores-panel');
 const busca=elemento('input');
 busca.type='search';
 busca.placeholder='Buscar computadores';
 busca.setAttribute('aria-label','Buscar por loja, marca, IP, computador ou tipo de conexão');
 const atualizar=botao('Atualizar',()=>carregar());
 const administrar=botao('Gerenciar credenciais',()=>abrirCredenciais());
 administrar.hidden=true;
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
 ferramentas.append(campoBusca,filtro,atualizar,administrar);
 const estado=mensagem();
 const moldura=elemento('div',undefined,'table-scroll');
 const tabela=elemento('table');
 const cabecalho=tabela.createTHead().insertRow();
 for (const titulo of ['Nome da loja','Marca','IP','Nome do computador','Tipo de conexão']) {
  const th=elemento('th',titulo);
  th.scope='col';
  cabecalho.append(th);
 }
 const corpo=tabela.createTBody();
 moldura.append(tabela);
 quadro.append(ferramentas,estado,moldura);
 conteudo.replaceChildren(quadro);
 let computadores=null, consulta, disponivel=false;
 let consultadoEm=0, inicioLocal=0;

 function mostrar() {
  corpo.replaceChildren();
  administrar.hidden=!disponivel||!podeEditar();
  if (!computadores) return;
  const termo=busca.value.trim().toLocaleLowerCase('pt-BR');
  const encontrados=linhasSomaShield(computadores,{
   filtro:filtro.value,termo,agora:consultadoEm+performance.now()-inicioLocal,disponivel,
  });
  for (const {pc,campos,desatualizado,semConexao,wifi} of encontrados) {
   const linha=corpo.insertRow();
   for (const valor of campos) linha.insertCell().textContent=valor;
   const computador=linha.cells[3];
   computador.append(elemento('p','Última comunicação: '+dataHora.format(pc.ultimaComunicacao),'subtext'));
   if (desatualizado) computador.append(elemento('strong','Dados desatualizados','subtext'));
   if (disponivel&&podeEditar()) computador.append(botao('Editar computador',()=>editar(pc)));
   if (wifi) linha.cells[4].append(elemento('p',wifi,'subtext'));
   if (semConexao) linha.cells[4].append(elemento('p','Nenhuma conexão Ethernet/Wi-Fi IPv4 informada nesta leitura','subtext'));
  }
  if (!encontrados.length) {
   const celula=corpo.insertRow().insertCell();
   celula.colSpan=5;
   celula.textContent=computadores.length?'Nenhum computador encontrado para a busca':'Nenhum computador registrado';
  }
 }

 function carregar() {
  consulta??=consultar().finally(()=>{consulta=undefined;});
  return consulta;
 }

 async function consultar() {
  atualizar.disabled=true;
  try {
   const dados=await api(rota);
   computadores=dados.computadores;
   consultadoEm=dados.consultadoEm;
   inicioLocal=performance.now();
   disponivel=true;
   estado.textContent='';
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
  const loja=campo('Nome da loja',pc.nomeLoja), marca=campo('Marca',pc.marca);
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
    await api(rota+'/editar',{id:pc.id,nomeLoja:loja.value,marca:marca.value,wifiAutorizado:wifi.value});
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
   const {instalacoes}=await api(caminho);
   lista.replaceChildren();
   for (const item of instalacoes) {
    const linha=elemento('li',item.nomeComputador
     ? item.nomeComputador+' · '+item.id : 'Aguardando primeiro registro · '+item.id);
    linha.append(elemento('p',item.ativa?'Credencial ativa':'Credencial revogada','subtext'));
    linha.append(botao('Substituir credencial',()=>executar('substituir',item.id)));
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

 busca.oninput=mostrar;
 filtro.onchange=mostrar;
 carregar();
 setInterval(carregar,intervalo);
}
