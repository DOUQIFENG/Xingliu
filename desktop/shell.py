#!/usr/bin/env python3
"""Standalone Xingliu software. Requires Python 3 with Tk and Node.js 18+."""
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import webbrowser
from pathlib import Path

ENGINE = base64.b64decode("@@ENGINE@@")
DATA = json.loads(base64.b64decode("@@BUNDLE@@"))
SAVE = Path.home() / ".xingliu" / (DATA["key"]+".json")

class Session:
    def __init__(self, directory, path=SAVE):
        self.path = Path(path)
        runtime = Path(directory) / "runtime.cjs"
        runtime.write_bytes(ENGINE)
        self.proc = subprocess.Popen([shutil.which("node") or "node", str(runtime)],
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     encoding="utf-8", text=True,
                                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))

    def call(self, **request):
        migrate = False
        if request.get("init"):
            request.update(DATA)
            previous = SAVE.with_name(DATA["legacyKey"] + ".json")
            migrate = self.path == SAVE and not SAVE.exists() and previous.is_file()
            source = previous if migrate else self.path
            if source.is_file():
                request["state"] = json.loads(source.read_text(encoding="utf-8"))
        self.proc.stdin.write(json.dumps(request, ensure_ascii=False) + "\n")
        self.proc.stdin.flush()
        response = self.proc.stdout.readline()
        if not response:
            raise RuntimeError("运行时意外退出，请确认 Node.js 版本。")
        result = json.loads(response)
        if "error" in result:
            raise ValueError(result["error"])
        if (migrate or result["rev"]) and result["state"]:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=self.path.parent, mode="w", encoding="utf-8", delete=False) as temp:
                json.dump(result["state"], temp, ensure_ascii=False)
            os.replace(temp.name, self.path)
        return result

    def close(self):
        self.proc.stdin.close()
        self.proc.wait(timeout=5)
        self.proc.stdout.close()

def show_window(session, model):
    import tkinter as tk
    from tkinter import messagebox, ttk
    root = tk.Tk()
    root.title(model["title"]+"  ·  星流")
    root.geometry("650x700")
    root.minsize(400, 370)
    bg, ink, dim, accent = "#f1f3fc", "#232640", "#5c6380", "#6654dc"
    root.configure(bg=bg)
    scroll = ttk.Scrollbar(root, orient="vertical")
    canvas = tk.Canvas(root, bg=bg, highlightthickness=0, yscrollcommand=scroll.set)
    scroll.config(command=canvas.yview)
    scroll.pack(side="right",fill="y")
    canvas.pack(fill="both", expand=True)
    body = tk.Frame(canvas, bg=bg, padx=24, pady=22)
    window = canvas.create_window(0,0,anchor="nw",window=body)
    canvas.bind("<Configure>",lambda event: canvas.itemconfigure(window,width=event.width))
    body.bind("<Configure>",lambda event: canvas.configure(scrollregion=canvas.bbox("all")))
    def wheel(n):
        if body.winfo_height() > canvas.winfo_height():
            canvas.yview_scroll(n,"units")
    root.bind_all("<MouseWheel>",lambda event: wheel(-1 if event.delta>0 else 1))
    root.bind_all("<Button-4>",lambda event: wheel(-1))
    root.bind_all("<Button-5>",lambda event: wheel(1))
    entries = {}
    def invoke(event_id):
        try:
            new = session.call(id=event_id,inputs={i:entry.get() for i,entry in entries.items()})
            render(new)
        except Exception as exc:
            messagebox.showwarning("星流",str(exc),parent=root)
    def add(parent, nodes, horizontal=False):
        for n in nodes:
            kind, label = n["kind"], n.get("label","")
            color = parent.cget("bg")
            stretch = kind not in ("button","secondary","link")
            if kind in ("row","card","columns"):
                card = kind=="card"
                w=tk.Frame(parent,bg="white" if card else color,padx=10 if card else 0,pady=6 if card else 0)
                add(w,n["children"],not card)
            elif kind=="input":
                w=tk.Entry(parent,font=("TkDefaultFont",13),bg="white",fg=ink,relief="flat",width=18,
                           highlightthickness=1,highlightcolor=accent,highlightbackground="#ced2e6")
                w.insert(0,label)
                entries[n["id"]]=w
                submit=next((x["id"] for x in nodes if x["kind"]=="button"),None)
                if submit is not None:
                    w.bind("<Return>",lambda event,i=submit: invoke(i))
            elif kind in ("button","secondary","link"):
                primary=kind!="secondary"
                if kind=="link":
                    callback=lambda url=n["url"]: webbrowser.open(url) if url.startswith(("https://","http://")) else None
                else:
                    callback=lambda i=n["id"]: invoke(i)
                w=tk.Button(parent,text=label,command=callback,bg=accent if primary else "#e5e7f5",
                            fg="white" if primary else ink,activebackground="#b9afff",padx=14,pady=8,
                            relief="flat",borderwidth=0,font=("TkDefaultFont",11,"bold"),cursor="hand2")
            elif kind=="progress":
                w=ttk.Progressbar(parent,maximum=n["max"],value=n["value"])
            elif kind=="stat":
                w=tk.Frame(parent,bg="white",padx=14,pady=10)
                tk.Label(w,bg="white",fg=dim,text=label,anchor="w").pack(fill="x")
                tk.Label(w,bg="white",fg=ink,text=n["value"],anchor="w",font=("TkDefaultFont",18,"bold")).pack(fill="x")
            else:
                size={"title":21,"heading":15,"badge":10}.get(kind,12)
                w=tk.Label(parent,text=label,bg=color,fg=accent if kind=="badge" else dim if kind=="paragraph" else ink,
                           anchor="w",justify="left",wraplength=355 if horizontal else 530,
                           font=("TkDefaultFont",size,"normal" if kind=="paragraph" else "bold"))
                w.bind("<Configure>",lambda event: event.widget.configure(wraplength=max(80,event.width-8)))
            w.pack(side="left" if horizontal else "top",fill="both" if horizontal else "x",
                   padx=4 if horizontal else 0,pady=5,expand=stretch and horizontal,ipady=7 if kind=="input" else 0)
    def render(new):
        entries.clear()
        for child in body.winfo_children():
            child.destroy()
        add(body,new["ui"])
    render(model)
    root.mainloop()

if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="xingliu_") as folder:
        session=Session(folder)
        try:
            model=session.call(init=True)
            if "--check" in sys.argv:
                print(model["title"],"OK")
            else:
                show_window(session,model)
        finally:
            session.close()
