// NYAWORKS 0.2.6. Adds one test comp; never saves or changes existing layers.
(function () {
    if (!app.project) { alert("请先打开一个测试项目。"); return; }
    var matches = ["ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"];
    var comp, layer, group, p, i, j, k, fps = 25, values;
    app.beginUndoGroup("NYAWORKS 0.2.6 批量改值测试");
    try {
        comp = app.project.items.addComp("NYAWORKS 0.2.6 批量改值", 1920, 1080, 1, 3, fps);
        comp.displayStartTime = 0;
        for (i = 2; i >= 0; i--) {
            layer = comp.layers.addText("卡片 " + String.fromCharCode(65 + i));
            group = layer.property("ADBE Transform Group");
            for (j = 0; j < 2; j++) {
                values = [[360+i*420,640-j*160],[80+j*20,80+j*20],-15+j*30,20+j*70];
                for (k = 0; k < matches.length; k++)
                    group.property(matches[k]).setValueAtTime((i*3+j*12)/fps,values[k]);
            }
        }
        comp.openInViewer();
        for (i = 1; i <= 3; i++) {
            layer = comp.layer(i);
            layer.selected = true;
            group = layer.property("ADBE Transform Group");
            for (k = 0; k < matches.length; k++) {
                p = group.property(matches[k]);
                p.setSelectedAtKey(1,true);
                p.setSelectedAtKey(2,true);
            }
        }
    } catch (err) {
        alert("创建样例失败，可撤销本次新增内容。\n" + err.toString());
    } finally { app.endUndoGroup(); }
}());
