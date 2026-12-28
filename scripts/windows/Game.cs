using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyVersion("2.0.1.0")]
[assembly:System.Reflection.AssemblyProduct("NeuroDrive")]
[assembly:System.Reflection.AssemblyTitle("NeuroDrive")]

sealed class Game : Form {
    const string Local = "http://127.0.0.1:47962";
    const string Connected = "https://neurodrive-chi.vercel.app";
    readonly string data;
    readonly bool test;
    readonly Panel home = new Panel();
    readonly WebView2 web = new WebView2();
    readonly Label status = new Label();
    Process server;
    bool starting, fullscreen;
    FormWindowState previous;
    string site;
    static readonly Color Mint = Color.FromArgb(151,241,201);
    static readonly Color Ink = Color.FromArgb(9,20,31);

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [STAThread] static void Main(string[] args) {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        bool fresh;
        using (var mutex = new Mutex(true,"NeuroDrive.Windows.2",out fresh)) {
            if (!fresh) { MessageBox.Show("NeuroDrive já está aberto."); return; }
            Application.Run(new Game(Array.IndexOf(args,"--smoke")>=0,Array.IndexOf(args,"--offline")>=0));
        }
    }
    Label Line(string text, int y, int size, Color color, FontStyle style) {
        var l=new Label {Text=text,ForeColor=color, Font=new Font("Segoe UI",size,style,GraphicsUnit.Pixel),
            AutoSize=true,Location=new Point(0,y), BackColor=Color.Transparent};
        home.Controls.Add(l);return l;
    }
    void Choice(string text,int y,bool online) {
        var b=new Button {Text=text, Bounds=new Rectangle(0,y,368,53),BackColor=!online?Color.FromArgb(31,56,73):Mint,
          ForeColor=!online?Color.White:Ink, Font=new Font("Segoe UI",16,FontStyle.Bold,GraphicsUnit.Pixel), FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand};
        b.FlatAppearance.BorderSize=0;b.Click+=delegate {Launch(online);}; home.Controls.Add(b);
    }
    Game(bool smoke,bool offline) {
        test=smoke;
        data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),test?"NeuroDrive-Smoke":"NeuroDrive");
        Directory.CreateDirectory(data);
        Text="NeuroDrive 2.0"; Icon=new Icon(Path.Combine(Application.StartupPath,"NeuroDrive.ico"),256,256);
        StartPosition=FormStartPosition.CenterScreen; ClientSize=new Size(1120,680);
        MinimumSize=new Size(740,520);BackColor=Ink;DoubleBuffered=true;
        BackgroundImage=Image.FromFile(Path.Combine(Application.StartupPath,"garage.jpg"));
        BackgroundImageLayout=ImageLayout.Zoom;
        home.Size=new Size(420,430);home.BackColor=Ink;
        Line("NEURO",0,57,Color.White,FontStyle.Bold|FontStyle.Italic);
        Line("DRIVE",53,57,Mint,FontStyle.Bold|FontStyle.Italic);
        Line("2.0    /    WINDOWS",137,14,Mint,FontStyle.Bold);
        Choice("Jogar online",186,true);
        Line("Conta do site · multiplayer e recordes",245,15,Color.White,FontStyle.Regular);
        Choice("Jogar offline",282,false);
        Line("Conta e progresso separados neste PC",341,15,Color.White,FontStyle.Regular);
        status.SetBounds(0,380,410,50);status.ForeColor=Mint;status.Text="F11   Tela cheia       Alt + F4   Sair";home.Controls.Add(status);
        Controls.Add(home);Resize+=delegate {PositionMenu();};PositionMenu();
        web.KeyDown+=delegate(object sender, KeyEventArgs e){
            if(e.KeyCode==Keys.F11){e.Handled=true;Full(!fullscreen);}
        };
        web.DefaultBackgroundColor=Ink;web.Dock=DockStyle.Fill;web.Visible=false;Controls.Add(web);
        FormClosed+=delegate {web.Dispose(); StopServer();};
        if(test){ShowInTaskbar=false;Opacity=0;}
        Full(true);
        Shown+=delegate{
            if(test){
                foreach(Control child in home.Controls){
                    var button=child as Button;
                    if(button!=null && button.Text==(offline?"Jogar offline":"Jogar online")){
                        button.PerformClick();return;
                    }
                }
                Report("Opção de jogo ausente",6);
            }
            else if(offline)Launch(false);
            else home.SelectNextControl(null,true,true,true,false);
        };
    }
    void Retry(string reason){
        web.Visible=false;home.Visible=true;starting=false;StopServer();
        foreach(Control child in home.Controls)if(child is Button)child.Visible=true;
        status.Text=reason;
    }
    void PositionMenu(){home.Location=new Point(ClientSize.Width/14,(ClientSize.Height-home.Height)/2);}
    void Full(bool on){
        if(on==fullscreen)return;
        fullscreen=on;
        if(on){previous=WindowState;WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Maximized;}
        else{WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.Sizable;WindowState=previous;}
    }
    protected override bool ProcessCmdKey(ref Message msg, Keys key){
        if(key==Keys.F11){Full(!fullscreen);return true;}
        return base.ProcessCmdKey(ref msg,key);
    }
    void StopServer(){
        if(server==null)return;
        if(!server.HasExited){server.StandardInput.Close();if(!server.WaitForExit(3000))server.Kill();}
        server.Dispose();server=null;
    }
    async Task StartServer(){
        var si=new ProcessStartInfo(Path.Combine(Application.StartupPath,"runtime","node.exe"),"server/desktop.cjs"){
          WorkingDirectory=Application.StartupPath,CreateNoWindow=true,UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardInput=true};
        si.EnvironmentVariables["ND_DATA"]=data;
        server=Process.Start(si);
        var line=server.StandardOutput.ReadLineAsync();
        if(await Task.WhenAny(line,Task.Delay(12000))!=line || await line!="ready")
            throw new Exception("Não foi possível iniciar o servidor local. Verifique se a porta 47962 está livre.");
    }
    void Report(string text,int code){
        File.WriteAllText(Path.Combine(data,"result.txt"),text);Environment.ExitCode=code;Close();
    }
    bool confirmingExit;
    void ConfirmExit(bool english){
        if(confirmingExit || IsDisposed)return;
        confirmingExit=true;
        var answer=MessageBox.Show(this,english?"Exit NeuroDrive? Any unfinished race will be lost.":"Sair do NeuroDrive? Uma corrida em andamento será perdida.",
            "NeuroDrive",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2);
        confirmingExit=false;
        if(answer==DialogResult.Yes)Close();
        else web.Focus();
    }
    const string ExitControls=@"(()=>{
        if(window!==window.top)return;
        window.addEventListener('load',()=>{
            const style=document.createElement('style');
            style.textContent=`
              button.nd-exit.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:40px;padding:9px 12px;color:#ffb4ac;background:#301f28;border:1px solid #88474b;border-radius:9px;white-space:nowrap}
              button.nd-exit.btn:hover,button.nd-exit.btn:focus-visible{background:#702e36;color:white}
              .nd-exit svg{width:18px;height:18px;flex:none}
              @media(max-width:1200px){.dash-profile .nd-exit span{display:none}}
            `;
            document.head.append(style);
            const english=()=> (window.NeuroI18n?.language||document.documentElement.lang).startsWith('en');
            for(const host of document.querySelectorAll('.dash-profile,.pause-actions,.online-home-link')){
                const b=document.createElement('button');
                b.type='button';b.className='btn nd-exit';b.translate=false;
                b.innerHTML='<svg aria-hidden=""true"" viewBox=""0 0 24 24"" fill=""none"" stroke=""currentColor"" stroke-width=""2.3"" stroke-linecap=""round""><path d=""M12 2v10M6 5a9 9 0 1 0 12 0""/></svg><span></span>';
                const update=()=>{
                    b.title=english()?'Exit game':'Sair do jogo';
                    b.setAttribute('aria-label',b.title);
                    b.lastChild.textContent=host.matches('.dash-profile')?(english()?'Exit':'Sair'):b.title;
                };
                update();window.addEventListener('neurodrive:language',update);
                b.onclick=()=>window.chrome.webview.postMessage(english()?'exit-en':'exit-pt');
                if(host.matches('a'))host.after(b);else host.append(b);
            }
        },{once:true});
    })();";
    async void Launch(bool online){
        if(starting)return;starting=true;
        foreach(Control child in home.Controls)if(child is Button)child.Visible=false;
        status.Text="Preparando a garagem…";
        try{
            site=online?Connected:Local;
            if(!online)await StartServer();
            if(web.CoreWebView2==null){
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"WebView2"));
                await web.EnsureCoreWebView2Async(env);
                var core=web.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.IsZoomControlEnabled=false;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.Settings.IsWebMessageEnabled=true;
                core.WebMessageReceived+=(sender,args)=>{
                    Uri source;
                    if(!Uri.TryCreate(args.Source,UriKind.Absolute,out source)||source.GetLeftPart(UriPartial.Authority)!=site)return;
                    var msg=args.WebMessageAsJson;
                    if(msg=="\"exit-pt\""||msg=="\"exit-en\"")
                        BeginInvoke(new Action(()=>ConfirmExit(msg=="\"exit-en\"")));
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(ExitControls);
                core.ContainsFullScreenElementChanged+=delegate{Full(core.ContainsFullScreenElement);};
                core.NavigationStarting+=(s,e)=>{
                    Uri u;
                    if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out u)||u.GetLeftPart(UriPartial.Authority)!=site){e.Cancel=true;return;}
                    if(site==Local && u.AbsolutePath=="/online.html"){
                        e.Cancel=true;
                        BeginInvoke(new Action(delegate{
                            if(MessageBox.Show("Abrir o modo conectado com a conta do site? Seu progresso local fica neste PC.","NeuroDrive",MessageBoxButtons.YesNo)==DialogResult.Yes){
                                site=Connected;core.Navigate(Connected+"/online.html");
                            }
                        }));
                    }
                };
                core.NewWindowRequested+=(s,e)=>{e.Handled=true;Uri u;if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&u.GetLeftPart(UriPartial.Authority)==site)BeginInvoke(new Action(()=>core.Navigate(u.AbsoluteUri)));};
                core.NavigationCompleted+=(s,e)=>{
                    if(e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled && (!e.IsSuccess || e.HttpStatusCode>=400)){
                        Retry("Falha ao conectar. Tente novamente ou jogue offline.");
                    }
                };
            }
            home.Visible=false;web.Visible=true;web.BringToFront();web.Focus();
            web.CoreWebView2.Navigate(site+"/corrida.html");
            if(test){
                for(int i=0;i<90;i++){
                    await Task.Delay(500);
                    if(await web.ExecuteScriptAsync("!!(document.readyState==='complete' && document.querySelector('#race-menu[open]') && !document.querySelector('#game-boot') && window.THREE && document.querySelector('#home-car-canvas:not([hidden])') && document.querySelector('#home-car-fallback[hidden]'))")=="true"){
                        if(!fullscreen || FormBorderStyle!=FormBorderStyle.None || Bounds!=Screen.FromControl(this).Bounds){
                            Report("Tela cheia incorreta: "+Bounds+" / "+Screen.FromControl(this).Bounds,3);return;
                        }
                        if(await web.ExecuteScriptAsync("!!(document.querySelector('.dash-profile .nd-exit') && document.querySelector('.pause-actions .nd-exit'))")!="true"){
                            Report("Botões de saída ausentes",5);return;
                        }
                        Full(false);
                        if(FormBorderStyle!=FormBorderStyle.Sizable){Report("Falha ao voltar para janela",4);return;}
                        Full(true);
                        Report("OK: saída no menu e pausa, tela cheia, janela, menu, THREE, garagem em "+site,0);return;
                    }
                }
                Report(await web.ExecuteScriptAsync("document.body.innerText.slice(0,400)"),2);
            }
        }catch(Exception ex){
            if(IsDisposed)return;
            Retry("Não foi possível abrir o jogo.");
            if(test){Report(ex.ToString(),1);return;}

            if(ex is WebView2RuntimeNotFoundException){
                if(MessageBox.Show("Instale o Microsoft Edge WebView2 Runtime. Abrir a página da Microsoft?","NeuroDrive",MessageBoxButtons.YesNo)==DialogResult.Yes)
                  Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            }else MessageBox.Show(ex.Message,"NeuroDrive");
        }
    }
}