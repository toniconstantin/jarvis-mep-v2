
import ifcopenshell, ifcopenshell.api as A
import numpy as np
f = A.run("project.create_file", version="IFC4")
proj = A.run("root.create_entity", f, ifc_class="IfcProject", name="Mini Office")
A.run("unit.assign_unit", f, length={"is_metric": True, "raw": "MILLIMETERS"})
ctx = A.run("context.add_context", f, context_type="Model")
body = A.run("context.add_context", f, context_type="Model", context_identifier="Body", target_view="MODEL_VIEW", parent=ctx)
site = A.run("root.create_entity", f, ifc_class="IfcSite", name="Site")
bld = A.run("root.create_entity", f, ifc_class="IfcBuilding", name="Mini Buero")
A.run("aggregate.assign_object", f, relating_object=proj, products=[site])
A.run("aggregate.assign_object", f, relating_object=site, products=[bld])
def place(el, x, y, z):
    m = np.eye(4); m[0][3]=x; m[1][3]=y; m[2][3]=z
    A.run("geometry.edit_object_placement", f, product=el, matrix=m, is_si=True)
def box(el, w, d, h):
    rep = A.run("geometry.add_wall_representation", f, context=body, length=w, height=h, thickness=d)
    A.run("geometry.assign_representation", f, product=el, representation=rep)
storeys = []
for i,(nm,z) in enumerate([("Erdgeschoss",0.0),("1. Obergeschoss",3.0)]):
    st = A.run("root.create_entity", f, ifc_class="IfcBuildingStorey", name=nm)
    st.Elevation = z*1000
    place(st, 0, 0, z)
    A.run("aggregate.assign_object", f, relating_object=bld, products=[st])
    storeys.append((st,z))
    # spaces: Buero 101 (6x4), Flur (6x2), WC (2x4)
    for (no,name,x,y,w,d) in [("%d01"%i,"Buero %d"%i,0,0,6,4),("%d02"%i,"Flur",0,4,8,2),("%d03"%i,"WC Damen",6,0,2,4)]:
        sp = A.run("root.create_entity", f, ifc_class="IfcSpace", name=no)
        sp.LongName = name
        place(sp, x, y, z); box(sp, w, d, 2.7)
        A.run("aggregate.assign_object", f, relating_object=st, products=[sp])
        q = A.run("pset.add_qto", f, product=sp, name="Qto_SpaceBaseQuantities")
        A.run("pset.edit_qto", f, qto=q, properties={"Height": 2700.0, "NetFloorArea": w*d*1e6})
    # walls: outer box 8x6 (0.3 thick), inner partition (0.1 thick)
    for (x,y,w,d) in [(-0.3,-0.3,8.6,0.3),(-0.3,6,8.6,0.3),(-0.3,0,0.3,6),(8,0,0.3,6),(6,0,0.1,4),(0,4,6,0.1)]:
        wl = A.run("root.create_entity", f, ifc_class="IfcWall", name="Wand")
        place(wl, x, y, z); box(wl, w, d, 3.0)
        A.run("spatial.assign_container", f, relating_structure=st, products=[wl])
        q = A.run("pset.add_qto", f, product=wl, name="Qto_WallBaseQuantities")
        A.run("pset.edit_qto", f, qto=q, properties={"Width": min(w,d)*1000})
    dr = A.run("root.create_entity", f, ifc_class="IfcDoor", name="Tuer %d"%i)
    dr.OverallWidth = 1000.0; dr.OverallHeight = 2100.0
    place(dr, 2.0, 3.98, z); box(dr, 1.0, 0.14, 2.1)
    A.run("spatial.assign_container", f, relating_structure=st, products=[dr])
    sl = A.run("root.create_entity", f, ifc_class="IfcSlab", name="Decke", predefined_type="FLOOR")
    place(sl, -0.3, -0.3, z-0.3); box(sl, 8.6, 6.6, 0.3)
    A.run("spatial.assign_container", f, relating_structure=st, products=[sl])
f.write("mini-office.ifc")
print("ok")
