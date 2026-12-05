using MediaBrowser.Controller.Api;
using MediaBrowser.Controller.Net;
using MediaBrowser.Model.Services;

namespace BetterTheEmby
{
    // Settings the web client needs only after signing in, kept out of the settings script anyone can load
    // (WebInjector): the folder tabs name libraries and folders.
    [Route("/BetterTheEmby/FolderTabs", "GET", Summary = "The folder tabs configuration (JSON text)")]
    [Authenticated]
    public class GetFolderTabs : IReturn<FolderTabsResult>
    {
    }

    public class FolderTabsResult
    {
        public string FolderTabs { get; set; } = string.Empty;
    }

    public class SettingsService : BaseApiService
    {
        public object Get(GetFolderTabs request)
        {
            return new FolderTabsResult { FolderTabs = Plugin.Instance?.Configuration?.FolderTabs ?? string.Empty };
        }
    }
}
