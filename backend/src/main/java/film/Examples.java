package film;

import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static film.Store.today;

@Component
@ConditionalOnProperty(name="filmin.demo",havingValue="true")
class Examples implements ApplicationRunner {
    final Store s;
    Examples(Store store){s=store;}
    @Transactional
    public void run(ApplicationArguments args){
        if(s.exists("members"))return;
        String[][] data={
            {"Aanya Iyer","Film Director","Chennai","After the Rain","Lead Actress","Feature Film","₹8,000 / day","Seeking a Tamil-speaking lead for a family drama. Please send a two-minute monologue."},
            {"Rohan Mehta","Cinematographer","Mumbai","Midnight Metro","Film Editor","Web Series","₹65,000 / month","Shape six episodes of a neo-noir thriller. Include a narrative edit."},
            {"Maya Rao","Casting Director","Hyderabad","Beyond the Hills","Camera Assistant","Documentary","₹6,000 / day","Assist a documentary unit filming in the Western Ghats."},
            {"Arjun Nair","Actor","Kochi","Low Tide","Sound Designer","Short Film","₹25,000 flat","Build a coastal soundscape for a Malayalam short."},
            {"Nisha Kapoor","Film Editor","Bengaluru","Rhythm","Dancer","Music Video","₹7,000 / day","Share a full-body contemporary dance reel."},
            {"Kabir Shah","Producer","Pune","The Long Way Home","Supporting Actor","Commercial","₹9,000 / day","Send a comedy scene and your availability for a two-day shoot."}
        };
        long[] people=new long[6];
        for(int i=5;i>=0;i--){
            var d=data[i];
            people[i]=s.add("insert into members(email,name,role,city,photo,bio) values(?,?,?,?,?,?)",
                i+"@example.invalid",d[0],d[1],d[2],i,"Currently working on "+d[3]+".");
            s.add("insert into jobs(author,title,role,category,city,pay,deadline,body,image) values(?,?,?,?,?,?,?,?,?)",
                people[i],d[3],d[4],d[5],d[2],d[6],today().plusDays(12+i*2).toString(),d[7],i);
        }
        long now=System.currentTimeMillis();
        String[] posts={
          "First look at After the Rain, our debut Tamil feature. We waited three evenings for this light. On the fourth, we got the shot in a single take.",
          "A frame from our night shoot in Mumbai. We lit this entire sequence with shop signs and a single bounce. What’s your go-to setup for shooting in the rain?",
          "Putting together a small documentary crew for Beyond the Hills. We’re looking for a camera assistant who loves working outdoors. Details are in Jobs."
        };
        for(int i=2;i>=0;i--){
            long id=s.add("insert into posts(author,body,media,created) values(?,?,?,?)",people[i],posts[i],"/"+i+".webp",now-3600000L*(i+1));
            s.db.update("insert into links values(?,?,'like')",people[4],id);
        }
        s.add("insert into spaces(author,kind,title,body,dayofevent,link) values(?,?,?,?,?,?)",
            people[2],"Group","Independent filmmakers","A space for practical production questions and crew recommendations across India.","","");
    }
}
