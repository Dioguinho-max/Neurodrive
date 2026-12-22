using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
[assembly:System.Reflection.AssemblyVersion("2.0.0.0")]
[assembly:System.Reflection.AssemblyProduct("NeuroDrive Nativo")]
class Launcher {
    [STAThread] static int Main(string[] args) {
        bool test=args.Length==1 && args[0]=="--smoke";
        var root=AppDomain.CurrentDomain.BaseDirectory;
        try {
            var start=new ProcessStartInfo(Path.Combine(root,"runtime","node.exe"),test?"game.cjs --smoke":"game.cjs"){
                WorkingDirectory=root, UseShellExecute=false, CreateNoWindow=true, RedirectStandardError=true
            };
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            start.EnvironmentVariables.Remove("NODE_PATH");
            using(var game=Process.Start(start)){
                string error=game.StandardError.ReadToEnd();
                game.WaitForExit();
                if(game.ExitCode!=0)throw new Exception("Falha no motor nativo ("+game.ExitCode+"). "+error);
            }
            return 0;
        }catch(Exception ex){
            string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"NeuroDriveNative");
            Directory.CreateDirectory(dir);
            File.WriteAllText(Path.Combine(dir,"erro.txt"),ex.ToString());
            if(!test)MessageBox.Show("O jogo não pôde iniciar. Verifique o suporte a OpenGL 3.3. Detalhes em "+dir+"\\erro.txt","NeuroDrive");
            return 1;
        }
    }
}