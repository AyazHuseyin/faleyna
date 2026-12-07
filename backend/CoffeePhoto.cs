using System.Buffers.Binary;

internal static class CoffeePhoto
{
    // Forward a single baseline JPEG scan. Omit all application and comment segments (including GPS/EXIF).
    public static byte[]? ForProvider(byte[] photo)
    {
        if(photo.Length is < 4 or > 2097152 || photo[0]!=255 || photo[1]!=216)return null;
        using var clean=new MemoryStream();
        clean.Write(photo,0,2);
        int pos=2;
        bool frame=false;
        while(pos+4<=photo.Length){
            int start=pos;
            if(photo[pos++]!=255)return null;
            byte marker=photo[pos++];
            int length=BinaryPrimitives.ReadUInt16BigEndian(photo.AsSpan(pos,2));
            if(length<2 || pos+length>photo.Length)return null;
            if(marker is >=224 and <=239 or 254){ pos+=length;continue; }
            if(marker is not (192 or 196 or 219 or 221 or 218))return null;
            if(marker==192){
                if(frame || length<8)return null;
                int height=BinaryPrimitives.ReadUInt16BigEndian(photo.AsSpan(pos+3));
                int width=BinaryPrimitives.ReadUInt16BigEndian(photo.AsSpan(pos+5));
                if(height is <1 or >4096 || width is <1 or >4096)return null;
                frame=true;
            }
            clean.Write(photo,start,length+2);pos+=length;
            if(marker!=218)continue;
            if(!frame)return null;
            int scan=pos;
            while(pos+1<photo.Length){
                if(photo[pos++]!=255)continue;
                byte next=photo[pos++];
                if(next is 0 or >=208 and <=215)continue;
                if(next!=217 || pos!=photo.Length)return null;
                clean.Write(photo,scan,pos-scan);
                return clean.ToArray();
            }
            return null;
        }
        return null;
    }
}
