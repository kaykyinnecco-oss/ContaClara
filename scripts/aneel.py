"""Carga ANEEL. O CSV monetário é lido como Decimal, sem conversão binária."""
import argparse, csv, gzip, hashlib, json, os, re, time, urllib.request as http
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
import duckdb

ROOT = Path('tmp')
ROOT.mkdir(exist_ok=True)
API = 'https://dadosabertos.aneel.gov.br/api/3/action/package_show?id='
ENDPOINT = 'https://neqhpywfnlkbhwalynwr.supabase.co/functions/v1/cc-aneel'
T = 'tarifas-distribuidoras-energia-eletrica'
C = 'componentes-tarifarias'
A = 'agentes-do-setor-eletrico'
IND = 'indger-indicadores-gerenciais-da-distribuicao'
FLAG = 'bandeiras-tarifarias'
URL = 'https://dadosabertos.aneel.gov.br/dataset/'
UF = dict(zip('11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53'.split(),
              'RO AC AM RR PA AP TO MA PI CE RN PB PE AL SE BA MG ES RJ SP PR SC RS MS MT GO DF'.split()))
NA = 'Não se aplica'
B1 = ['Tarifa de Aplicação','B1','Convencional','Residencial','Residencial',NA,NA,'MWh',NA]
sources = {}
def encode(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
def digest(obj):
    return hashlib.sha256(encode(obj)).hexdigest()
def decimal(value):
    if not value.strip(): return None
    if not re.fullmatch(r'-?[0-9.]*,?[0-9]+',value): raise ValueError('valor não reconhecido')
    return format(Decimal(value.replace('.','').replace(',','.')),'f')
def fetch(url):
    for attempt in range(4):
        try:
            with http.urlopen(url,timeout=60) as r: return r.read()
        except Exception:
            if attempt==3: raise
            time.sleep(2**attempt)
def source_files(cached,baseline=None):
    choices={T:r'tarifas-homologadas-distribuidoras-energia-eletrica\.csv',A:'agentes-setor-eletrico.csv',
             'flags':'bandeira-tarifaria-acionamento.csv','indger':'indger-dados-comerciais.parquet',
             C:r'componentes-tarifarias-\d{4}\.parquet'}
    jobs=[]
    for k,match in choices.items():
        path=ROOT/(k+'.json')
        if not cached:
            print('catálogo',k,flush=True)
            path.write_bytes(fetch(API+{'flags':FLAG,'indger':IND}.get(k,k)))
        info=json.loads(path.read_bytes())['result']
        for idx,r in enumerate(info['resources']):
            if re.fullmatch(match,r['url'].split('/')[-1]):
                jobs.append((k,ROOT/(k+str(idx)+'.'+r['format'].lower()),r))
    if baseline and not cached:
        indexed=baseline['meta']['sources']
        current={path.name:(r['url'],r['last_modified']) for _,path,r in jobs}
        verified={name:(v['url'],v['modified']) for name,v in indexed.items() if v['modified']}
        if current==verified and len(verified)==len(indexed):
            hashes=set(baseline['manifest'].values())
            if set(call(dict(op='check',hashes=sorted(hashes)))['known'])==hashes:
                print('Fontes CKAN sem alteração e blocos conferidos',len(hashes),flush=True)
                return None
    # Reuse an artifact only if the CKAN resource, modification and checksum agree.
    cache=ROOT/'source-hashes.json'
    previous=json.loads(cache.read_bytes()) if cache.exists() else {}
    def download(job):
        k,path,r=job
        old=previous.get(path.name,{})
        reusable=(path.is_file() and r['last_modified'] and old.get('url')==r['url']
                  and old.get('modified')==r['last_modified']
                  and old.get('sha256')==hashlib.sha256(path.read_bytes()).hexdigest())
        if not cached and not reusable:
            if not r['url'].startswith('https://dadosabertos.aneel.gov.br/'): raise ValueError('domínio da fonte')
            data=fetch(r['url'])
            print('recurso',path.name,len(data),flush=True)
            if r['size'] and len(data)!=r['size']: raise ValueError('publicação incompleta')
            path.write_bytes(data)
        if not path.stat().st_size or r['size'] and path.stat().st_size!=r['size']: raise ValueError(str(path))
        sources[path.name]=dict(url=r['url'],modified=r['last_modified'],sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    with ThreadPoolExecutor(4) as pool:list(pool.map(download,jobs))
    if not cached: cache.write_bytes(encode(sources))
    files=defaultdict(list)
    for k,p,_ in jobs: files[k].append(p)
    if len(files[C])<15:raise ValueError('série de componentes incompleta')
    return files
def read_csv(path):
    with path.open(encoding='utf-8-sig',newline='') as f: yield from csv.reader(f,delimiter=';')
def agents(files):
    registry={r[1]:r[2:4] for r in read_csv(files[A][0]) if r[4]=='A' and r[6]=='1'}
    db=duckdb.connect()
    db.execute("set threads=3")
    rows=db.execute("""with u as (
          select *,max(DatReferenciaInformada) over(partition by NumCNPJ) last_month
          from read_parquet(?) where QtdUCAtiva>0)
        select NumCNPJ,max(SigAgente),max(NomTipoOutorga),max(last_month),
          list(distinct CodMunicipioIBGE order by CodMunicipioIBGE),count(distinct NomTipoOutorga)
          from u where DatReferenciaInformada=last_month group by 1 order by 1""",[str(files['indger'][0])]).fetchall()
    result={}
    for n,s,t,dt,cities,types in rows:
        key=str(n).zfill(14)
        if key not in registry or types!=1 or t not in ('Concessão','Permissão'): raise ValueError('conferir outorga '+key)
        cities=[str(c) for c in cities if str(c)[:2] in UF]
        result[key]=dict(alias=s,legal=registry[key][1],grant=t,asof=str(dt),cities=cities,
                         uf=sorted({UF[c[:2]] for c in cities}))
    return result,registry
def wire_data(paths):
    # Fio B da aplicação residencial convencional. Não confundir com TUSD total.
    fields=duckdb.connect().execute("""select NumCPFCNPJ,DatInicioVigencia,DatFimVigencia,
          cast(VlrComponenteTarifario as decimal(22,9)),DscResolucaoHomologatoria
          from read_parquet(?,union_by_name=true) where DscComponenteTarifario='TUSD_FioB'
          and DscBaseTarifaria='Tarifa de Aplicação' and DscUnidade='R$/MWh'
          and DscSubGrupoTarifario='B1' and DscModalidadeTarifaria='Convencional'
          and DscClasseConsumidor='Residencial' and DscSubClasseConsumidor='Residencial'
          and DscDetalheConsumidor='Não se aplica' and DscPostoTarifario='Não se aplica'
          and SigNomeAgenteAcessante='Não se aplica'""",[[str(p) for p in paths]]).fetchall()
    amounts=defaultdict(set)
    for n,a,b,x,res in fields:
        if x is not None and res:
            amounts[(str(n).zfill(14),str(a),str(b),res)].add(str(x))
    return {key:next(iter(values)) for key,values in amounts.items() if len(values)==1}
def generate(files):
    agencies,reg=agents(files)
    wire=wire_data(files[C])
    rows=read_csv(files[T][0])
    header=next(rows)
    if len(header)!=17 or header[-2:]!=['VlrTUSD','VlrTE']: raise ValueError('layout de tarifas alterado')
    dims=defaultdict(dict)
    groups=defaultdict(lambda:defaultdict(set))
    reference=None
    count=0
    for gen,res,sig,n,a,b,*rest in rows:
        if not reference:reference=gen
        if reference!=gen or date.fromisoformat(a)>date.fromisoformat(b) or len(n)!=14:raise ValueError('vigência, data ou identificação')
        key=tuple(rest[:9])
        if key[7] not in ['MWh','kW']: raise ValueError('nova unidade '+key[7])
        d=dims[n].setdefault(key,len(dims[n]))
        groups[n][sig,res,a,b].add((d,decimal(rest[9]),decimal(rest[10])))
        count+=1
    flags={m:[color,decimal(v)] for _,m,color,v in list(read_csv(files['flags'][0]))[1:]}
    blocks=[];catalog={};total=0;conflicts=0;gaps=0;overlaps=0
    for n in sorted(groups):
        definitions=list(dims[n])
        periods=[]; b1=[]
        for (s,r,a,b),values in sorted(groups[n].items(),key=lambda x:x[0][2:]+x[0][:2]):
            tuples=sorted(values,key=str)
            total+=len(tuples)
            conflicts+=sum(i>1 for i in Counter(t[0] for t in tuples).values())
            periods.append([s,r,a,b,tuples])
            for d,tusd,te in tuples:
                if list(definitions[d])==B1:
                    b1.append(dict(start=a,end=b,te=te,tusd=tusd,wire=wire.get((n,a,b,r)),resolution=r))
        block=dict(cnpj=n,dimensions=definitions,periods=periods)
        block['digest']=digest(block)
        blocks.append(block)
        if n not in agencies:
            if any(a<=reference<=b for _,_,a,b,_ in periods):raise ValueError('nova distribuidora '+n)
            continue
        for left,right in zip(b1,b1[1:]):
            delta=(date.fromisoformat(right['start'])-date.fromisoformat(left['end'])).days
            gaps+=delta>1
            overlaps+=delta<1
        valid=[x for x in b1 if x['start']<=reference<=x['end']]
        if len(valid)>1:raise ValueError('conflito B1 vigente '+n)
        names=list(dict.fromkeys(p[0] for p in periods if p[0] not in ('Não Informado','')))
        agency=agencies[n]
        agency.update(name=(names or [agency['alias']])[-1],names=names,activeB1=len(valid)==1,
                      last=max(p[3] for p in periods),active=any(p[2]<=reference<=p[3] for p in periods))
        catalog[n]=dict(agency=agency,b1=b1)
    if set(agencies)!=set(catalog):raise ValueError('sem histórico '+str(set(agencies)-set(catalog)))
    meta=dict(reference=reference,sources=sources,rows=total,raw=count,duplicates=count-total,conflicts=conflicts,
              b1_gaps=gaps,b1_overlaps=overlaps,registration=len(reg),expected=len(catalog),
              coverage=sum(x['agency']['activeB1'] for x in catalog.values()),historical=len(blocks))
    release=dict(op='activate',meta=meta,manifest={b['cnpj']:b['digest'] for b in blocks},catalog=catalog,flags=flags)
    release['version']=digest(release)
    print({k:v for k,v in meta.items() if k!='sources'},release['version'],flush=True)
    return release,blocks
def report(release):
    ref=release['meta']['reference']
    with (ROOT/'coverage.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f,delimiter=';')
        w.writerow('referência;sigla;CNPJ;razão social;UF;outorga;tarifa vigente;B1 residencial vigente;início;fim;TE R$/MWh;TUSD R$/MWh;Fio B R$/MWh;resolução;fonte;PDF real validado;entrada manual;economia validada com fatura real;limitações e pendências;último mês INDGER'.split(';'))
        for n,x in sorted(release['catalog'].items(),key=lambda t:t[1]['agency']['name']):
            a=x['agency'];valid=[v for v in x['b1'] if v['start']<=ref<=v['end']]
            rate=valid[0] if valid else x['b1'][-1] if x['b1'] else {}
            note='Homologar layout e incidências locais' if valid else 'Sem vigência. Datas da última publicação. Não extrapolar'
            if not rate.get('resolution'):note+=' | sem resolução identificada, projeção bloqueada'
            if not rate.get('wire'):note+=' | sem Fio B correspondente'
            w.writerow([ref,a['name'],n,a['legal'],'/'.join(a['uf']),a['grant'],'Sim' if a['active'] else 'Não','Sim' if valid else 'Não',rate.get('start'),rate.get('end'),
             *[str(rate[k]).replace('.',',') if valid and rate.get(k) is not None else '' for k in ('te','tusd','wire')],rate.get('resolution'),URL+T,'Não','Sim','Não',note,a['asof']])
def call(payload):
    url=os.environ['ACTIONS_ID_TOKEN_REQUEST_URL']+'&audience=contaclara-aneel'
    token=json.loads(fetch(http.Request(url,headers={'Authorization':'Bearer '+os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})))['value']
    req=http.Request(ENDPOINT,data=gzip.compress(encode(payload),compresslevel=3),headers={'x-ingest':token,'Content-Type':'application/octet-stream'})
    try:
        return json.loads(fetch(req))
    except http.HTTPError as e:
        print(e.code,e.read()[:160]);raise
def publish(release,blocks):
    known=set(call(dict(op='check',hashes=list(release['manifest'].values())))['known'])
    if not blocks and known!=set(release['manifest'].values()):raise ValueError('blocos necessários ausentes')
    pending=[b for b in blocks if b['digest'] not in known]
    print('blocos novos',len(pending),flush=True)
    for i in range(0,len(pending),13):
        print(i,call(dict(op='stage',blocks=pending[i:i+13])),flush=True)
    print(call(release),flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--publish',action='store_true')
    parser.add_argument('--cached',action='store_true')
    parser.add_argument('--replay',action='store_true',help='Reprocessar somente o manifesto auditado do repositório')
    args=parser.parse_args()
    try:
        release=None
        if args.replay or args.publish:
            release=json.loads(Path('tests/data/aneel.json').read_bytes())
            version=release.pop('version')
            if digest(release)!=version:raise ValueError('manifesto alterado')
            release['version']=version
            blocks=[]
        if not args.replay:
            files=source_files(args.cached,release)
            if files is not None:release,blocks=generate(files)
        report(release)
        (ROOT/'release.json').write_bytes(encode(release))
        if args.publish:publish(release,blocks)
    except Exception as e:
        if args.publish:call(dict(op='failure',meta={'reason':type(e).__name__,'source':URL+T,'run':os.getenv('GITHUB_RUN_ID')}))
        raise
