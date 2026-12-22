using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyVersion("2.0.0.0")]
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
            Application.Run(new Game(args.Length==1 && args[0]=="--smoke"));
        }
    }
    Label Line(string text, int y, int size, Color color, FontStyle style) {
        var l=new Label {Text=text,ForeColor=color, Font=new Font("Segoe UI",size,style,GraphicsUnit.Pixel),
            AutoSize=true,Location=new Point(0,y), BackColor=Color.Transparent};
        home.Controls.Add(l);return l;
    }
    void Choice(string text,int y,bool online) {
        var b=new Button {Text=text, Bounds=new Rectangle(0,y,368,53),BackColor=online?Color.FromArgb(31,56,73):Mint,
          ForeColor=online?Color.White:Ink, Font=new Font("Segoe UI",16,FontStyle.Bold,GraphicsUnit.Pixel), FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand};
        b.FlatAppearance.BorderSize=0;b.Click+=delegate {Launch(online);}; home.Controls.Add(b);
    }
    Game(bool smoke) {
        test=smoke;
        data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),test?"NeuroDrive-Smoke":"NeuroDrive");
        Directory.CreateDirectory(data);
        Text="NeuroDrive 2.0"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen; ClientSize=new Size(1120,680);
        MinimumSize=new Size(740,520);BackColor=Ink;DoubleBuffered=true;
        BackgroundImage=Image.FromFile(Path.Combine(Application.StartupPath,"garage.jpg"));
        BackgroundImageLayout=ImageLayout.Zoom;
        home.Size=new Size(420,430);home.BackColor=Ink;
        Line("NEURO",0,57,Color.White,FontStyle.Bold|FontStyle.Italic);
        Line("DRIVE",53,57,Mint,FontStyle.Bold|FontStyle.Italic);
        Line("2.0    /    WINDOWS",137,14,Mint,FontStyle.Bold);
        Choice("Jogar neste PC",186,false);
        Line("Sem internet · conta e progresso locais",245,15,Color.White,FontStyle.Regular);
        Choice("Jogar conectado",282,true);
        Line("Conta do site · multiplayer e recordes",341,15,Color.White,FontStyle.Regular);
        status.SetBounds(0,380,410,50);status.ForeColor=Mint;status.Text="F11   Tela cheia       Alt + F4   Sair";home.Controls.Add(status);
        Controls.Add(home);Resize+=delegate {PositionMenu();};PositionMenu();
        web.KeyDown+=delegate(object sender, KeyEventArgs e){
            if(e.KeyCode==Keys.F11){e.Handled=true;Full(!fullscreen);}
        };
        web.DefaultBackgroundColor=Ink;web.Dock=DockStyle.Fill;web.Visible=false;Controls.Add(web);
        FormClosed+=delegate {web.Dispose(); StopServer();};
        if(test){ShowInTaskbar=false;Opacity=0;Shown+=delegate{Launch(false);};}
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
    async void Launch(bool online){
        if(starting)return;starting=true;status.Text="Preparando a garagem…";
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
                core.Settings.IsWebMessageEnabled=false;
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
                    if(!e.IsSuccess && e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled){
                        web.Visible=false;home.Visible=true;starting=false;StopServer();
                        status.Text="Falha ao conectar. Tente novamente ou jogue neste PC.";
                    }
                };
            }
            home.Visible=false;web.Visible=true;web.BringToFront();web.Focus();
            web.CoreWebView2.Navigate(site+"/corrida.html");
            if(test){
                for(int i=0;i<90;i++){
                    await Task.Delay(500);
                    if(await web.ExecuteScriptAsync("!!(document.querySelector('#race-menu[open]') && !document.querySelector('#game-boot') && window.THREE && document.querySelector('#home-car-canvas:not([hidden])') && document.querySelector('#home-car-fallback[hidden]'))")=="true"){
                        Report("OK: menu, THREE, garagem e servidor local",0);return;
                    }
                }
                Report(await web.ExecuteScriptAsync("document.body.innerText.slice(0,400)"),2);
            }
        }catch(Exception ex){
            if(IsDisposed)return;
            StopServer();starting=false;
            if(test){Report(ex.ToString(),1);return;}
            status.Text="Não foi possível abrir o jogo.";
            if(ex is WebView2RuntimeNotFoundException){
                if(MessageBox.Show("Instale o Microsoft Edge WebView2 Runtime. Abrir a página da Microsoft?","NeuroDrive",MessageBoxButtons.YesNo)==DialogResult.Yes)
                  Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            }else MessageBox.Show(ex.Message,"NeuroDrive");
        }
    }
}