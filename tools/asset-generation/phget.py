import json,os,sys,hashlib,urllib.request
from concurrent.futures import ThreadPoolExecutor
out=sys.argv[1]
ids="decrepit_wallpaper damaged_plaster dark_wooden_planks dirty_carpet concrete_wall_006 dirty_tiles GothicBed_01 GothicCabinet_01 GothicCommode_01 ClassicNightstand_01 Chandelier_01 vintage_grandfather_clock_01 ornate_mirror_01 fancy_picture_frame_01 hanging_picture_frame_01 wooden_bookshelf_worn book_encyclopedia_set_01 treasure_chest large_castle_door large_iron_gate side_table_01 ArmChair_01 Rockingchair_01 marble_bust_01 vintage_flashlight dead_quiver_trunk vintage_telephone_wall_clock vintage_microscope SchoolDesk_01 metal_office_desk Television_01 wheelchair_01 wooden_display_shelves_01 WoodenTable_01".split()
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch/1.0'}),timeout=60).read()
jobs=[]
def lst(i):
    k=json.loads(get('https://api.polyhaven.com/files/'+i))['gltf']['1k']['gltf']
    base=os.path.join(out,i); r=[(k['url'],os.path.join(base,i+'.gltf'),k['md5'])]
    for rel,x in k.get('include',{}).items():
        p=os.path.normpath(os.path.join(base,rel))
        assert p.startswith(base+os.sep),rel
        r.append((x['url'],p,x['md5']))
    return r
def dl(j):
    u,p,m=j
    if not (os.path.exists(p) and hashlib.md5(open(p,'rb').read()).hexdigest()==m):
        d=get(u)
        if hashlib.md5(d).hexdigest()!=m: return 'BAD '+p
        os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(d)
with ThreadPoolExecutor(6) as p:
    for r in p.map(lst,ids): jobs+=r
    bad=[b for b in p.map(dl,jobs) if b]
print(len(ids),'assets',len(jobs),'files; bad:',bad)
