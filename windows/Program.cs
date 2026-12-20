using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CompassHorizon
{
    // Compass Horizon pour Windows : affiche l'appli en ligne dans sa propre fenêtre, sans barre de navigateur.
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Fenetre());
        }
    }

    class Fenetre : Form
    {
        const string Adresse = "https://utilisateur-git-hub24.github.io/compass-horizon/";
        const string Hote = "utilisateur-git-hub24.github.io";
        readonly WebView2 vue = new WebView2();

        public Fenetre()
        {
            Text = "Compass Horizon";
            using (var s = typeof(Fenetre).Assembly.GetManifestResourceStream("CompassHorizon.compass.ico"))
                if (s != null) Icon = new Icon(s);
            BackColor = Color.FromArgb(11, 14, 27);
            StartPosition = FormStartPosition.CenterScreen;
            var ecran = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(1280, ecran.Width - 40), Math.Min(860, ecran.Height - 40));
            MinimumSize = new Size(380, 500);
            vue.Dock = DockStyle.Fill;
            vue.DefaultBackgroundColor = BackColor;
            Controls.Add(vue);
            Load += async (o, e) => await Demarrer();
        }

        async System.Threading.Tasks.Task Demarrer()
        {
            try
            {
                // Les données de l'appli sont gardées dans le profil Windows de l'utilisateur.
                var dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Compass Horizon", "WebView2");
                var env = await CoreWebView2Environment.CreateAsync(null, dossier);
                await vue.EnsureCoreWebView2Async(env);
            }
            catch (Exception)
            {
                if (MessageBox.Show("Compass Horizon a besoin du composant Microsoft Edge WebView2, absent de cet ordinateur.\n\nOuvrir la page de téléchargement de Microsoft ?",
                        "Compass Horizon", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
                    Ouvrir("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
                Close();
                return;
            }
            var w = vue.CoreWebView2;
            w.Settings.AreDevToolsEnabled = false;
            w.Settings.IsStatusBarEnabled = false;
            w.Settings.AreBrowserAcceleratorKeysEnabled = true;
            w.Settings.IsZoomControlEnabled = true;
            w.DocumentTitleChanged += (o, e) => Text = string.IsNullOrWhiteSpace(w.DocumentTitle) ? "Compass Horizon" : w.DocumentTitle;
            // Liens externes (e-mails, autres sites) : ouverts dans le navigateur par défaut.
            w.NavigationStarting += (o, e) => { if (!Interne(e.Uri)) { e.Cancel = true; Ouvrir(e.Uri); } };
            w.NewWindowRequested += (o, e) =>
            {
                e.Handled = true;
                if (Interne(e.Uri)) w.Navigate(e.Uri); else Ouvrir(e.Uri);
            };
            w.Navigate(Adresse);
        }

        static bool Interne(string adresse)
        {
            if (!Uri.TryCreate(adresse, UriKind.Absolute, out var u)) return true;
            if (u.Scheme == "about" || u.Scheme == "blob" || u.Scheme == "data") return true;
            return u.Scheme == "https" && u.Host == Hote && u.AbsolutePath.StartsWith("/compass-horizon");
        }

        static void Ouvrir(string adresse)
        {
            if (!Uri.TryCreate(adresse, UriKind.Absolute, out var u)) return;
            if (u.Scheme != "https" && u.Scheme != "http" && u.Scheme != "mailto") return;
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); } catch { }
        }
    }
}
