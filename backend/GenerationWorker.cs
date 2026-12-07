using Npgsql;
using System.Text.Json;

internal sealed class GenerationWorker(NpgsqlDataSource db,GeminiReader provider,ILogger<GenerationWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        while(!ct.IsCancellationRequested){
            try {
                if(!await ProcessOne(ct)) await Task.Delay(TimeSpan.FromSeconds(5),ct);
            } catch(Exception ex) when(!ct.IsCancellationRequested && ex is NpgsqlException or HttpRequestException or OperationCanceledException){
                // The current lease expires; maintenance retries or refunds after its attempt limit.
                log.LogWarning("Yorum üretimi geçici olarak durdu.");
                await Task.Delay(TimeSpan.FromSeconds(10),ct);
            }
        }
    }
    private async Task<bool> ProcessOne(CancellationToken ct)
    {
        Guid job,token;
        await using(var claim=db.CreateCommand("SELECT id,lease_token FROM app.claim_generation()"))
        await using(var row=await claim.ExecuteReaderAsync(ct)){
            if(!await row.ReadAsync(ct))return false;
            job=row.GetGuid(0);token=row.GetGuid(1);
        }
        ReadingMaterial? input=null;
        await using(var query=db.CreateCommand("SELECT kind,version,template,note,cards,chart::text FROM app.generation_input($1,$2)")){
            query.Parameters.AddWithValue(job);query.Parameters.AddWithValue(token);
            await using var row=await query.ExecuteReaderAsync(ct);
            if(await row.ReadAsync(ct))input=new(row.GetString(0),row.GetInt32(1),row.GetString(2),row.IsDBNull(3)?null:row.GetString(3),
                row.GetFieldValue<string[]>(4),row.IsDBNull(5)?null:JsonSerializer.Deserialize<JsonElement>(row.GetString(5)));
        }
        if(input?.Kind=="coffee"){
            await using var query=db.CreateCommand("SELECT * FROM app.generation_photos($1,$2)");
            query.Parameters.AddWithValue(job); query.Parameters.AddWithValue(token);
            await using var rows=await query.ExecuteReaderAsync(ct);
            var photos=new List<byte[]>();
            while(await rows.ReadAsync(ct))photos.Add(rows.GetFieldValue<byte[]>(0));
            input=input with {Photos=photos.ToArray()};
        }
        var result=input is null?null:await provider.Read(input,ct);
        await using var finish=db.CreateCommand("SELECT app.finish_generation($1,$2,$3::jsonb)");
        finish.Parameters.AddWithValue(job); finish.Parameters.AddWithValue(token);
        finish.Parameters.Add(new NpgsqlParameter{NpgsqlDbType=NpgsqlTypes.NpgsqlDbType.Text,
            Value=result is null?DBNull.Value:JsonSerializer.Serialize(result,JsonSerializerOptions.Web)});
        await finish.ExecuteScalarAsync(ct);
        return true;
    }
}
