import json,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
ids="decrepit_wallpaper damaged_plaster dark_wooden_planks diagonal_parquet dirty_carpet concrete_wall_006 dirty_tiles GothicBed_01 GothicCabinet_01 GothicCommode_01 ClassicNightstand_01 Chandelier_01 Chandelier_03 lantern_chandelier_01 vintage_grandfather_clock_01 ornate_mirror_01 fancy_picture_frame_01 fancy_picture_frame_02 hanging_picture_frame_01 wooden_bookshelf_worn decorative_book_set_01 book_encyclopedia_set_01 treasure_chest large_castle_door large_iron_gate brass_candleholders wooden_candlestick side_table_01 ArmChair_01 Rockingchair_01 gothic_statue marble_bust_01 vintage_flashlight dead_tree_trunk vintage_telephone_wall_clock chemistry_set vintage_microscope SchoolDesk_01 metal_office_desk Television_01 wheelchair_01 vintage_cabinet_01 wooden_display_shelves_01 dead_quiver_trunk tree_small_02 gothic_coffee_table WoodenTable_01 dining_chair_02".split()
def g(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'asset-fetch/1.0'}),timeout=20))
def f(i):
    try:
        d=g('https://api.polyhaven.com/files/'+i); a=g('https://api.polyhaven.com/info/'+i)
        k=d.get('gltf',{}).get('1k',{}).get('gltf')
        sz=(k['size']+sum(x['size'] for x in k.get('include',{}).values()))/1e6 if k else 0
        return f"{i:34} gltf1k {sz:5.1f}MB polys {a.get('polycount')} dims(mm) {[round(x) for x in a.get('dimensions') or []]} by {','.join(a['authors'])}"
    except Exception as e: return f"{i} ERR {e}"
with ThreadPoolExecutor(8) as p: print('\n'.join(p.map(f,ids)))
