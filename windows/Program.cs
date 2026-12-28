using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Diagnostics;
using System.Reflection;
using System.Text.Json;

namespace WeeMovies;

internal static class Program {
    [STAThread]
    static void Main() {
        ApplicationConfiguration.Initialize();
        Application.Run(new Desktop());
    }
}

internal sealed class Desktop : Form {
    const string Home = "https://hob32.github.io/MOV732/";
    readonly WebView2 browser = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(9,9,11) };
    FormWindowState savedState;
    Rectangle savedBounds;

    static string Read(string name) {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    public Desktop() {
        Text = "WeeMovies";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = browser.DefaultBackgroundColor;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(1200, 760);
        MinimumSize = new Size(380, 420);
        Controls.Add(browser);
        Shown += Start;
    }

    static bool Domain(string host, string suffix) =>
        host == suffix || host.EndsWith("." + suffix, StringComparison.Ordinal);

    // WebView2 persists the registration, but needs the unpacked files on later launches.
    static async Task<bool> InstallShield(CoreWebView2Profile profile, string appData) {
        string folder = Path.Combine(appData, "Shield");
        string registration = Path.Combine(appData, "Shield.id");
        try {
            Directory.CreateDirectory(folder);
            var files = new[] { "manifest.json", "guard.js", "status.js", "rules.json" };
            var contents = files.ToDictionary(name => name, Read);
            var updates = files.Where(name => {
                string target = Path.Combine(folder, name);
                return !File.Exists(target) || File.ReadAllText(target) != contents[name];
            }).ToArray();
            string id = File.Exists(registration) ? File.ReadAllText(registration) : "";
            var current = (await profile.GetBrowserExtensionsAsync())
                .FirstOrDefault(x => x.Id == id && x.Name == "WeeMovies Shield");
            if (current != null && updates.Length == 0) return current.IsEnabled;
            if (current != null) await current.RemoveAsync();
            foreach (var name in updates) {
                string path = Path.Combine(folder, name);
                string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
                File.WriteAllText(temp, contents[name]);
                File.Move(temp, path, true);
            }
            var installed = await profile.AddBrowserExtensionAsync(folder);
            File.WriteAllText(registration, installed.Id);
            return installed.IsEnabled;
        } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException
            or NotSupportedException or System.Runtime.InteropServices.COMException
            or ArgumentException or InvalidOperationException) {
            return false;
        }
    }

    async void Start(object? sender, EventArgs args) {
        try {
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WeeMovies", "WebView");
            var options = new CoreWebView2EnvironmentOptions { AreBrowserExtensionsEnabled = true };
            var environment = await CoreWebView2Environment.CreateAsync(null, profile, options);
            await browser.EnsureCoreWebView2Async(environment);
            var core = browser.CoreWebView2;
            core.Settings.AreDefaultScriptDialogsEnabled = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.ScriptDialogOpening += (_, _) => {};
            core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            core.DownloadStarting += (_, e) => e.Cancel = true;
            core.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith(Home, StringComparison.Ordinal);
            core.NewWindowRequested += (_, e) => {
                e.Handled = true;
                if (e.IsUserInitiated && Uri.TryCreate(e.Uri, UriKind.Absolute, out var link)
                    && link.Scheme == "https" && (link.Host == "www.themoviedb.org" || link.Host == "www.youtube.com" ||
                        System.Text.RegularExpressions.Regex.IsMatch(link.AbsoluteUri, @"^https://(matchora[.](pro|st|cyou)/embed/(match|channel)/[1-9][0-9]{0,12}|streams[.]esportex[.]site/playn#[a-zA-Z0-9_+=/-]+|www[.]dazn[.]com/en-US/sport/Sport:2x2oqzx60orpoeugkd754ga17|www[.]nfl[.]com/ways-to-watch/|www[.]fifa[.]com/en/dazn|f1tv[.]formula1[.]com/)$"))) {
                    try { Process.Start(new ProcessStartInfo(link.AbsoluteUri) { UseShellExecute = true }); }
                    catch (System.ComponentModel.Win32Exception) { MessageBox.Show("Please set a default browser to open external links."); }
                }
            };
            core.ContainsFullScreenElementChanged += (_, _) => {
                if (core.ContainsFullScreenElement) {
                    savedState = WindowState;
                    savedBounds = Bounds;
                    WindowState = FormWindowState.Normal;
                    FormBorderStyle = FormBorderStyle.None;
                    Bounds = Screen.FromControl(this).Bounds;
                } else {
                    FormBorderStyle = FormBorderStyle.Sizable;
                    Bounds = savedBounds;
                    WindowState = savedState;
                }
            };

            using var rules = JsonDocument.Parse(Read("rules.json"));
            string[] Domains(int n, string key) => rules.RootElement[n].GetProperty("condition").GetProperty(key).Deserialize<string[]>()!;
            var ads = Domains(0, "requestDomains");
            var scripts = Domains(1, "excludedRequestDomains");
            var players = Domains(1, "initiatorDomains");
            var frames = Domains(2, "excludedRequestDomains").Append("www.youtube-nocookie.com").ToArray();
            core.FrameNavigationStarting += (_, e) => {
                if (e.Uri == "about:blank") return;
                e.Cancel = !Uri.TryCreate(e.Uri, UriKind.Absolute, out var target) ||
                    target.Scheme != "https" ||
                    (target.GetLeftPart(UriPartial.Path) != Home + "assets/tv-player.html" &&
                     !frames.Any(d => Domain(target.IdnHost, d)));
            };
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += (_, e) => {
                if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out var uri) || uri.Scheme != "https") return;
                bool block = ads.Any(d => Domain(uri.IdnHost, d));
                if (!block && e.ResourceContext == CoreWebView2WebResourceContext.Script) {
                    string referer = e.Request.Headers.Contains("Referer") ? e.Request.Headers.GetHeader("Referer") : "";
                    bool restricted = Uri.TryCreate(referer, UriKind.Absolute, out var origin)
                        ? players.Any(d => Domain(origin.IdnHost, d))
                        : !e.Request.Uri.StartsWith(Home, StringComparison.Ordinal)
                          && uri.IdnHost is not ("www.youtube-nocookie.com" or "www.youtube.com" or "s.ytimg.com");
                    block = restricted && !scripts.Any(d => Domain(uri.IdnHost, d));
                }
                if (block) e.Response = environment.CreateWebResourceResponse(null, 403, "Blocked", "Cache-Control: no-store");
            };
            bool extension = await InstallShield(core.Profile, Path.GetDirectoryName(profile)!);
            if (!extension) await core.AddScriptToExecuteOnDocumentCreatedAsync(Read("guard.js"));
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if (self === top && location.href.startsWith('" + Home + "')) window.weeClient = {platform:'windows', filtered:true, framePolicy:2, videoShield:true, playApi:true, backupPlayers:true,sportPlayer:true,sportsChannels:true, extension:" +
                (extension ? "true" : "false") + "};");
            core.Navigate(Home);
        } catch (Exception ex) {
            if (IsDisposed) return;
            MessageBox.Show(this,"WeeMovies could not start. Check Microsoft Edge WebView2 Runtime and reopen the app.\n\n" + ex.Message, Text);
            Close();
        }
    }
}
