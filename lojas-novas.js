const hoje=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const br=s=>s?s.split('-').reverse().join('/'):'—';
const rota='/api/lojas-novas';
function el(tag,texto='',classe=''){
 const n=document.createElement(tag);
 n.textContent=texto;
 n.className=classe;
 return n;
}
function botao(texto,onclick){
 const b=el('button',texto);
 b.type='button';
 b.onclick=onclick;
 return b;
}
export function painelLojas(antigos,api,auth,editar){
 const linha=el('div','','linha-lojas');
 const card=botao('',()=>abrir(false));
 card.className='surface novas-card';
 const total=el('strong','…');
 card.append(el('b','Lojas Novas'),total,el('span','Acompanhar lojas →'));
 linha.append(card,antigos);
 const carregar=()=>api(rota,auth()).then(lista=>{
  total.textContent=lista.length;
  return lista;
 });
 carregar().catch(()=>total.textContent='—');
 async function abrir(){
  const modal=el('dialog','','novas');
  modal.setAttribute('aria-label','Lojas Novas');
  document.body.append(modal);
  modal.onclose=()=>modal.remove();
  modal.append(el('p','Carregando lojas…'));
  modal.showModal();
  let lojas;
  try{lojas=await carregar()}catch(e){
   modal.replaceChildren(el('p',e.message),botao('Fechar',()=>modal.close()));
   return;
  }
  let ocupado=false;
  async function gravar(dados){
   if(ocupado)return;
   ocupado=true;
   try{
    lojas=await api(rota,{method:'POST',headers:{...auth().headers,'Content-Type':'application/json'},body:JSON.stringify(dados)});
    total.textContent=lojas.length;
    listar();
   }catch(e){alert(e.message)}
   finally{ocupado=false}
  }
  function listar(relatorio=false){
   const topo=el('header');
   topo.append(el('h2',relatorio?'Lojas Novas • '+br(hoje()):'Lojas Novas'));
   if(relatorio)topo.append(botao('Voltar',()=>listar()),botao('Imprimir / PDF',()=>window.print()));
   else{
    if(editar())topo.append(botao('Adicionar loja',()=>formulario()));
    topo.append(botao('Gerar relatório',()=>listar(true)));
   }
   topo.append(botao('Fechar',()=>modal.close()));
   const tabela=el('table'),cab=el('tr');
   for(const titulo of ['Loja','Montagem de TI','Inauguração','Conexão','Instalados','Link 1','Link 2','Status e andamento'])cab.append(el('th',titulo));
   tabela.append(cab);
   for(const loja of lojas){
    const tr=el('tr'),nome=el('td');
    nome.append(el('strong',loja.nome,loja.inauguracao?'inaugurada':''));
    if(!relatorio&&editar()){
     nome.append(botao('Editar',()=>formulario(loja)));
     if(!loja.inauguracao)nome.append(botao('Loja inaugurada',()=>formulario(loja,true)));
     nome.append(botao('Retirar loja do cartão',()=>{
      if(confirm('Retirar '+loja.nome+' do acompanhamento?'))gravar({id:loja.id,versao:loja.versao,retirar:true});
     }));
    }
    const n=loja.links.filter(l=>l.instalado).length;
    const dias=loja.inauguracao&&loja.rede!=='Outra conexão'&&n<2?
     '\n'+(Date.parse(hoje())-Date.parse(loja.inauguracao))/86400000+' dia(s) desde a inauguração':'';
    tr.append(nome,el('td',br(loja.ti)),el('td',br(loja.inauguracao)),el('td',loja.rede+dias),el('td',n+' de 2'));
    for(const l of loja.links)tr.append(el('td',(l.instalado?'Instalado':'Pendente')+'\nPrevisão '+br(l.previsao)+'\n'+l.detalhes));
    tr.append(el('td',(loja.inauguracao?'Inaugurada':'Pré-inauguração')+' • '+['Aguardando links','Instalação parcial','Links instalados'][n]+'\n'+loja.descricao));
    tabela.append(tr);
   }
   modal.replaceChildren(topo,lojas.length?tabela:el('p','Nenhuma loja em acompanhamento.'));
  }
  function formulario(loja={links:[{},{}]},inaugurar=false){
   const f=el('form');
   function campo(grupo,titulo,valor,tipo='text',max=500){
    const label=el('label',titulo);
    const input=el(tipo==='select'?'select':tipo==='textarea'?'textarea':'input');
    if(tipo==='select'){
     for(const item of ['Outra conexão','4G','Somente banda larga'])input.add(new Option(item,item));
    }else if(tipo!=='textarea')input.type=tipo;
    if(tipo==='checkbox')input.checked=!!valor;
    else input.value=valor??'';
    if(tipo==='text'||tipo==='textarea')input.maxLength=max;
    label.append(input);
    grupo.append(label);
    return input;
   }
   const nome=campo(f,'Nome da loja',loja.nome,'text',120);
   nome.required=true;
   const ti=campo(f,'Montagem de TI',loja.ti,'date');
   const data=campo(f,'Data de inauguração',inaugurar?hoje():loja.inauguracao,'date');
   data.max=hoje();
   data.required=inaugurar;
   const rede=campo(f,'Conexão atual',loja.rede??'Outra conexão','select');
   const links=loja.links.map((l,i)=>{
    const g=el('fieldset');
    g.append(el('legend','Link '+(i+1)));
    f.append(g);
    const prev=campo(g,'Previsão de instalação',l.previsao,'date');
    const det=campo(g,'Detalhes',l.detalhes,'textarea');
    const ok=campo(g,'Instalado',l.instalado,'checkbox');
    return ()=>({previsao:prev.value,detalhes:det.value,instalado:ok.checked});
   });
   const desc=campo(f,'Andamento da instalação',loja.descricao,'textarea',2000);
   const salvar=el('button',inaugurar?'Confirmar inauguração':'Salvar');
   f.append(salvar,botao('Cancelar',()=>listar()));
   f.onsubmit=e=>{
    e.preventDefault();
    gravar({id:loja.id,versao:loja.versao,nome:nome.value,ti:ti.value,inauguracao:data.value,rede:rede.value,descricao:desc.value,links:links.map(ler=>ler())});
   };
   modal.replaceChildren(el('h2',inaugurar?'Loja inaugurada':loja.id?'Editar loja':'Adicionar loja'),f);
   (inaugurar?data:nome).focus();
  }
  listar();
 }
 return linha;
}
