internal static class AngelCards
{
    private static readonly IReadOnlyDictionary<string, string> Names = new Dictionary<string, string>
    {
        ["angel-01-umut"] = "Umut",
        ["angel-02-sifa"] = "Şifa",
        ["angel-03-cesaret"] = "Cesaret",
        ["angel-04-bolluk"] = "Bolluk",
        ["angel-05-ask"] = "Aşk",
        ["angel-06-sabir"] = "Sabır",
        ["angel-07-koruma"] = "Koruma",
        ["angel-08-mucize"] = "Mucize",
        ["angel-09-affetme"] = "Affetme",
        ["angel-10-yenilenme"] = "Yenilenme",
        ["angel-11-icgoru"] = "İçgörü",
        ["angel-12-huzur"] = "Huzur",
        ["angel-13-denge"] = "Denge",
        ["angel-14-ozgurluk"] = "Özgürlük",
        ["angel-15-bereket"] = "Bereket",
        ["angel-16-sadakat"] = "Sadakat",
        ["angel-17-ilham"] = "İlham",
        ["angel-18-isik"] = "Işık",
    };

    public static string DisplayName(string code) => Names.TryGetValue(code, out var name) ? name : code;
}
